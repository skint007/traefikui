import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { invalidateServerConfig } from "@/hooks/config-invalidation";
import { allResourcesQuery, combineInstances } from "@/hooks/use-all-servers";
import type { InstanceResources } from "@/lib/instance/resource-summary";

const local: InstanceResources = {
  serverId: null,
  name: "Local",
  router: { data: [{ name: "a@file", detail: "Host(`a`)" }] },
  service: { data: [{ name: "a@file" }, { name: "b@file" }] },
  middleware: { data: [] },
};
const slow: InstanceResources = {
  serverId: "b", name: "Slow", router: { pending: true }, service: { pending: true }, middleware: { pending: true },
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("combining instances", () => {
  it("lists every resource with where it lives, and counts by kind", () => {
    const { resources, summaries } = combineInstances([local, slow]);
    expect(resources).toHaveLength(3);
    expect(resources[0]).toEqual({
      name: "a@file", detail: "Host(`a`)", type: "router", serverName: "Local", serverId: null,
    });
    expect(summaries).toMatchObject([
      { key: "local", counts: { router: 1, service: 2, middleware: 0 }, loading: false },
      { key: "b", name: "Slow", counts: { router: 0, service: 0, middleware: 0 }, loading: true },
    ]);
  });

  it("keeps the last resources of a server that now fails", () => {
    const { resources, summaries } = combineInstances([
      { ...local, router: { data: local.router.data, error: "Request timed out" } },
    ]);
    expect(resources.filter((resource) => resource.type === "router")).toHaveLength(1);
    expect(summaries[0]).toMatchObject({ error: "Request timed out", loading: false, counts: { router: 1 } });
  });
});

describe("refreshing the overview", () => {
  const observe = (answer: InstanceResources[]) => {
    vi.useFakeTimers();
    const fetch = vi.fn(async () => new Response(JSON.stringify(answer)));
    vi.stubGlobal("fetch", fetch);
    const client = new QueryClient();
    const observer = new QueryObserver(client, allResourcesQuery(15_000));
    const unsubscribe = observer.subscribe(() => undefined);
    return { client, fetch, observer, stop: () => { unsubscribe(); client.clear(); } };
  };

  // TanStack Query does not poll without a window, so this checks the interval it would use.
  it("polls at the usual interval, and sooner only while a server is still answering", () => {
    const client = new QueryClient();
    const options = allResourcesQuery(15_000);
    const intervalAfter = (instances: InstanceResources[]) => {
      client.setQueryData(options.queryKey, instances);
      const query = client.getQueryCache().find<InstanceResources[]>({ queryKey: options.queryKey });
      if (!query || typeof options.refetchInterval !== "function") throw new Error("Missing query");
      return options.refetchInterval(query as never);
    };
    expect(intervalAfter([local])).toBe(15_000);
    expect(intervalAfter([local, slow])).toBe(2_000);
    client.clear();
  });

  it("refreshes after a config change on any server", async () => {
    const { client, fetch, stop } = observe([local]);
    try {
      await vi.advanceTimersByTimeAsync(0);
      const changed = invalidateServerConfig(client, "b");
      await vi.advanceTimersByTimeAsync(500);
      await changed;
      expect(fetch).toHaveBeenCalledTimes(2);
    } finally { stop(); }
  });

  it("keeps the same data object when nothing changed, so the page does not recompute", async () => {
    const { fetch, observer, stop } = observe([local]);
    try {
      await vi.advanceTimersByTimeAsync(0);
      const { data } = observer.getCurrentResult();
      await observer.refetch();
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(observer.getCurrentResult().data).toBe(data);
    } finally { stop(); }
  });
});
