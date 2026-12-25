import { MutationObserver, onlineManager, QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { invalidateServerConfig } from "@/hooks/config-invalidation";
import { traefikQueries } from "@/hooks/traefik-queries";

const clients: QueryClient[] = [];

function createClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 5_000 } },
  });
  clients.push(client);
  return client;
}

afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
  vi.unstubAllGlobals();
  onlineManager.setOnline(true);
});

function mockResources() {
  const fetchResource = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const body = url.includes("resource-map")
      ? { "example@file": "example.yml" }
      : url.includes("/config/list")
        ? ["example.yml"]
        : url.includes("/config/read")
          ? { content: "http: {}", parsed: { http: {} } }
          : [{ name: "example@file", rule: "Host(`example.com`)", type: "loadbalancer" }];
    return new Response(JSON.stringify(body));
  });
  vi.stubGlobal("fetch", fetchResource);
  return fetchResource;
}

describe("shared resource queries", () => {
  it.each(["write", "delete", "rename", "duplicate"])("keeps a paused %s request and its invalidation on the original server", async (operation) => {
    const client = createClient();
    const writes: string[] = [];
    const targets: string[] = [];
    client.setQueryData(traefikQueries.routers("remote-a").queryKey, []);
    client.setQueryData(traefikQueries.routers("remote-b").queryKey, []);
    const options = (serverId: string) => ({
      mutationKey: ["config", operation, serverId],
      mutationFn: async () => { writes.push(serverId); },
      onMutate: () => ({ serverId }),
      onSuccess: async (_data: void, _variables: void, context: { serverId: string } | undefined) => {
        if (!context) throw new Error("Missing mutation target");
        targets.push(context.serverId);
        await invalidateServerConfig(client, context.serverId);
      },
    });
    onlineManager.setOnline(false);
    const observer = new MutationObserver(client, options("remote-a"));
    const pending = observer.mutate();
    await vi.waitFor(() => expect(observer.getCurrentResult().isPaused).toBe(true));
    observer.setOptions(options("remote-b"));
    onlineManager.setOnline(true);
    await client.resumePausedMutations();
    await pending;
    expect(writes).toEqual(["remote-a"]);
    expect(targets).toEqual(["remote-a"]);
    expect(client.getQueryState(traefikQueries.routers("remote-a").queryKey)?.isInvalidated).toBe(true);
    expect(client.getQueryState(traefikQueries.routers("remote-b").queryKey)?.isInvalidated).toBe(false);
  });

  it("refreshes resources, config files and maps only for the affected server", async () => {
    const client = createClient();
    const request = mockResources();
    const observers = [
      new QueryObserver(client, traefikQueries.routers(null)),
      new QueryObserver(client, traefikQueries.services(null)),
      new QueryObserver(client, traefikQueries.middlewares(null)),
      new QueryObserver(client, traefikQueries.resourceMap(null)),
      new QueryObserver(client, { queryKey: ["config", "files", null], queryFn: async () => { await fetch("/api/config/list"); return ["example.yml"]; } }),
      new QueryObserver(client, { queryKey: ["config", "file", "example.yml", null], queryFn: async () => { await fetch("/api/config/read"); return { content: "http: {}", parsed: { http: {} } }; } }),
      new QueryObserver(client, traefikQueries.routers("remote-a")),
      new QueryObserver(client, traefikQueries.resourceMap("remote-a")),
    ];
    const subscriptions = observers.map((observer) => observer.subscribe(() => undefined));
    try {
      await vi.waitFor(() => expect(observers.every((observer) => observer.getCurrentResult().isSuccess)).toBe(true));
      expect(request).toHaveBeenCalledTimes(8);
      request.mockClear();

      // Both a successful local save and the local SSE stream use this boundary.
      await invalidateServerConfig(client, null);
      expect(request).toHaveBeenCalledTimes(6);
      expect(request.mock.calls.some(([url]) => typeof url === "string" && url.includes("serverId="))).toBe(false);
      expect(observers.every((observer) => observer.getCurrentResult().isSuccess)).toBe(true);

      request.mockClear();
      await invalidateServerConfig(client, "remote-a");
      expect(request).toHaveBeenCalledTimes(2);
      expect(request.mock.calls.every(([url]) => typeof url === "string" && url.includes("serverId=remote-a"))).toBe(true);
    } finally {
      subscriptions.forEach((unsubscribe) => unsubscribe());
    }
  });
});
