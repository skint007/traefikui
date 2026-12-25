import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Snapshots } from "../snapshots";

let snapshots: Snapshots;
beforeEach(() => {
  vi.useFakeTimers();
  snapshots = new Snapshots();
});
afterEach(() => vi.useRealTimers());

const minutes = (count: number) => vi.advanceTimersByTimeAsync(count * 60_000);
const seconds = (count: number) => vi.advanceTimersByTimeAsync(count * 1_000);

describe("shared snapshots", () => {
  it("answers any number of callers with one load, for about one polling interval", async () => {
    const load = vi.fn(async () => ["a"]);
    const callers = Array.from({ length: 8 }, () => snapshots.get("b", "routers", load));
    expect(await Promise.all(callers)).toEqual(Array(8).fill(["a"]));
    await seconds(13);
    await snapshots.get("b", "routers", load);
    expect(load).toHaveBeenCalledTimes(1);
    // A tab polling every 15 seconds always gets a new load.
    await seconds(2);
    await snapshots.get("b", "routers", load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("keeps servers and kinds apart", async () => {
    await snapshots.get("a", "routers", async () => "a routers");
    await snapshots.get("b", "routers", async () => "b routers");
    await snapshots.get("a", "services", async () => "a services");
    const never = async () => "unexpected";
    expect(await snapshots.get("a", "routers", never)).toBe("a routers");
    expect(await snapshots.get("b", "routers", never)).toBe("b routers");
    expect(await snapshots.get("a", "services", never)).toBe("a services");
  });

  it("does not ask a failing server again for a minute, and then recovers", async () => {
    const load = vi.fn(async () => "up").mockRejectedValueOnce(new Error("offline"));
    await expect(snapshots.get("b", "routers", load)).rejects.toThrow("offline");
    await seconds(30);
    await expect(snapshots.get("b", "routers", load)).rejects.toThrow("offline");
    expect(load).toHaveBeenCalledTimes(1);
    await minutes(1);
    expect(await snapshots.get("b", "routers", load)).toBe("up");
  });

  it("loads again after a change instead of joining a load that started before it", async () => {
    const old = Promise.withResolvers<string>();
    const load = vi.fn(async () => "new").mockImplementationOnce(() => old.promise);
    const before = snapshots.get("b", "routers", load);
    snapshots.changed("b");
    const after = snapshots.get("b", "routers", load);
    old.resolve("old");
    expect(await before).toBe("old");
    expect(await after).toBe("new");
  });

  it("does not hold on to a result from before Traefik applied the change", async () => {
    const load = vi.fn(async () => "applied").mockResolvedValueOnce("not applied yet");
    snapshots.changed("b");
    await seconds(0.5);
    expect(await snapshots.get("b", "routers", load)).toBe("not applied yet");
    await seconds(5);
    expect(await snapshots.get("b", "routers", load)).toBe("applied");
    await seconds(5);
    await snapshots.get("b", "routers", load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("only refreshes the server that changed", async () => {
    const load = vi.fn(async () => "x");
    await snapshots.get("a", "routers", load);
    await snapshots.get("b", "routers", load);
    snapshots.changed("b");
    await snapshots.get("a", "routers", load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("forgets a server that was edited or removed", async () => {
    const load = vi.fn(async () => "x");
    await snapshots.get("b", "routers", load);
    snapshots.forget("b");
    await snapshots.get("b", "routers", load);
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("peeking for an overview", () => {
  it("does not let a slow server hold up the answer", async () => {
    const slow = Promise.withResolvers<string>();
    const answer = snapshots.peek("b", "routers", () => slow.promise, 1_000);
    await seconds(1);
    expect(await answer).toEqual({ pending: true });
    slow.resolve("late");
    await seconds(0);
    expect(await snapshots.peek("b", "routers", async () => "unexpected", 1_000)).toEqual({ data: "late" });
  });

  it("returns the last good result beside an error or a pending load", async () => {
    await snapshots.get("b", "routers", async () => "good");
    await seconds(20);
    expect(await snapshots.peek("b", "routers", async () => { throw new Error("offline"); }, 1_000))
      .toEqual({ data: "good", error: new Error("offline") });
    await minutes(2);
    const pending = snapshots.peek("b", "routers", () => new Promise<string>(() => undefined), 1_000);
    await seconds(1);
    expect(await pending).toEqual({ data: "good", error: new Error("offline"), pending: true });
  });

  it("leaves no timers behind", async () => {
    await snapshots.peek("b", "routers", async () => "x", 1_000);
    expect(vi.getTimerCount()).toBe(0);
  });
});
