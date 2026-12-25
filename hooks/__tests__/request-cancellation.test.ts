import { createServer } from "node:http";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { traefikQueries } from "@/hooks/traefik-queries";
import { resourcePollingOptions } from "@/hooks/refresh-policy";

let fixture: ReturnType<typeof createServer>;
let client: QueryClient;
const counts = new Map<string, number>();
let hangingClosed = 0;
const originalFetch = globalThis.fetch;
beforeEach(async () => {
  counts.clear();
  hangingClosed = 0;
  client = new QueryClient({ defaultOptions: { queries: { staleTime: 5_000 } } });
  fixture = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://fixture");
    const target = url.searchParams.get("serverId") ?? "local";
    counts.set(target, (counts.get(target) ?? 0) + 1);
    if (target === "hanging") {
      response.on("close", () => { hangingClosed++; });
      response.writeHead(200, { "Content-Type": "application/json" });
      response.write("[");
    } else if (target === "failing") {
      response.writeHead(503);
      response.end(JSON.stringify({ error: "Agent offline" }));
    } else if (target === "timeout") {
      response.writeHead(504);
      response.end(JSON.stringify({ error: "Request timed out after 10 seconds" }));
    } else response.end(JSON.stringify([{ name: "healthy@file" }]));
  });
  await new Promise<void>((resolve) => fixture.listen(0, "127.0.0.1", resolve));
  const address = fixture.address();
  if (!address || typeof address === "string") throw new Error("No fixture port");
  // Node has no document base URL. Resolve the browser's relative API URLs,
  // then use the real fetch implementation and real HTTP/body cancellation.
  const origin = `http://127.0.0.1:${address.port}`;
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
    originalFetch(typeof input === "string" ? new URL(input, origin) : input, init));
});
afterEach(async () => {
  client.clear();
  vi.unstubAllGlobals();
  fixture.closeAllConnections();
  await new Promise<void>((resolve) => fixture.close(() => resolve()));
});

describe("query cancellation and bounded retries", () => {
  it("cancels a real request on server switch and on final observer unsubscribe", async () => {
    const observer = new QueryObserver(client, traefikQueries.routers("hanging"));
    const unsubscribe = observer.subscribe(() => undefined);
    await expect.poll(() => counts.get("hanging")).toBe(1);
    observer.setOptions(traefikQueries.routers("healthy"));
    await expect.poll(() => hangingClosed).toBe(1);
    await expect.poll(() => observer.getCurrentResult().isSuccess).toBe(true);
    expect(observer.getCurrentResult().data).toEqual([{ name: "healthy@file" }]);
    observer.setOptions(traefikQueries.routers("hanging"));
    await expect.poll(() => counts.get("hanging")).toBe(2);
    unsubscribe();
    await expect.poll(() => hangingClosed).toBe(2);
  });

  it("keeps a healthy server usable through failures and browser body deadlines", async () => {
    const [healthy, hanging, failing] = ["healthy", "hanging", "failing"].map((serverId) =>
      new QueryObserver(client, { ...traefikQueries.routers(serverId), ...resourcePollingOptions(30_000) }));
    const subscriptions = [healthy, hanging, failing].map((observer) => observer.subscribe(() => undefined));
    try {
      await expect.poll(() => healthy.getCurrentResult().data).toEqual([{ name: "healthy@file" }]);
      expect(hanging.getCurrentResult().isFetching).toBe(true);
      // Polling handles recovery; each resource makes one failed attempt.
      await expect.poll(() => failing.getCurrentResult().isError, { timeout: 3_000 }).toBe(true);
      await expect.poll(() => hanging.getCurrentResult().isError, { timeout: 17_000 }).toBe(true);
      expect(hanging.getCurrentResult().error?.message).toBe("Request timed out after 15 seconds");
      expect(healthy.getCurrentResult().isSuccess).toBe(true);
      expect(Object.fromEntries(counts)).toEqual({ healthy: 1, hanging: 1, failing: 1 });
      await expect.poll(() => hangingClosed).toBe(1);
    } finally {
      subscriptions.forEach((unsubscribe) => unsubscribe());
    }
  }, 21_000);

  it("shows timeout text and does not retry an upstream deadline", async () => {
    await expect(client.fetchQuery(traefikQueries.routers("timeout"))).rejects.toThrow("Request timed out after 10 seconds");
    expect(counts.get("timeout")).toBe(1);
  });
});
