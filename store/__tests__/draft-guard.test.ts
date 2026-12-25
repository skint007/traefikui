import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDraftGuard } from "../draft-guard";

const guard = () => useDraftGuard.getState();
beforeEach(() => useDraftGuard.setState({ dirty: false, pending: null }));

describe("draft guard", () => {
  it("lets the user leave at once when nothing is unsaved", () => {
    const proceed = vi.fn();
    guard().leave(proceed, "Discard");
    expect(proceed).toHaveBeenCalledTimes(1);
    expect(guard().pending).toBeNull();
  });

  it("holds the action until the user discards the draft", () => {
    const proceed = vi.fn();
    guard().setDirty(true);
    guard().leave(proceed, "Discard and switch");
    expect(proceed).not.toHaveBeenCalled();
    expect(guard().pending?.confirmLabel).toBe("Discard and switch");
    guard().discard();
    expect(proceed).toHaveBeenCalledTimes(1);
    expect(guard()).toMatchObject({ dirty: false, pending: null });
  });

  it("drops the action when the user stays", () => {
    const proceed = vi.fn();
    guard().setDirty(true);
    guard().leave(proceed, "Discard");
    guard().stay();
    expect(proceed).not.toHaveBeenCalled();
    expect(guard()).toMatchObject({ dirty: true, pending: null });
  });
});
