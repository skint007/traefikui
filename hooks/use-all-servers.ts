"use client";

import { useMemo } from "react";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { resourcePollingOptions } from "@/hooks/refresh-policy";
import { fetchAPI } from "@/lib/client-request";
import type { ResourceKind } from "@/lib/config/resource-files";
import type { InstanceResources, ResourceSummary } from "@/lib/instance/resource-summary";
import { useUIStore } from "@/store/ui-store";

export interface GlobalResource extends ResourceSummary {
  type: ResourceKind;
  serverName: string;
  serverId: string | null;
}

export interface InstanceSummary {
  key: string;
  name: string;
  counts: Record<ResourceKind, number>;
  /** The first failure. Counts may come from an earlier success. */
  error?: string;
  /** Nothing has loaded yet. */
  loading: boolean;
}

const KINDS = ["router", "service", "middleware"] as const;
/** Ask again soon while a slow server is still answering. */
const PENDING_INTERVAL_MS = 2_000;

export function allResourcesQuery(pollingInterval: number) {
  const polling = resourcePollingOptions(pollingInterval);
  return queryOptions({
    queryKey: ["resources"],
    queryFn: ({ signal }) => fetchAPI<InstanceResources[]>("/api/resources", { signal }),
    ...polling,
    refetchInterval: (query) => {
      const pending = query.state.status === "success" &&
        query.state.data?.some((instance) => KINDS.some((kind) => instance[kind].pending));
      return pending ? PENDING_INTERVAL_MS : polling.refetchInterval(query);
    },
  });
}

export function combineInstances(instances: InstanceResources[]) {
  const resources: GlobalResource[] = instances.flatMap((instance) => KINDS.flatMap((kind) =>
    (instance[kind].data ?? []).map((resource) => ({
      ...resource,
      type: kind,
      serverName: instance.name,
      serverId: instance.serverId,
    }))));
  const summaries: InstanceSummary[] = instances.map((instance) => ({
    key: instance.serverId ?? "local",
    name: instance.name,
    counts: {
      router: instance.router.data?.length ?? 0,
      service: instance.service.data?.length ?? 0,
      middleware: instance.middleware.data?.length ?? 0,
    },
    error: KINDS.map((kind) => instance[kind].error).find(Boolean),
    loading: KINDS.every((kind) => !instance[kind].data && instance[kind].pending),
  }));
  return { resources, summaries };
}

export function useAllServersResources() {
  const pollingInterval = useUIStore((s) => s.pollingInterval);
  // Unchanged polls keep the same data object, so nothing below runs again.
  const { data, error } = useQuery(allResourcesQuery(pollingInterval));
  const combined = useMemo(() => combineInstances(data ?? []), [data]);
  return { ...combined, isLoading: !data && !error, error };
}
