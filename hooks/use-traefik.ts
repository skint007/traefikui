"use client";

import { useQuery } from "@tanstack/react-query";
import { useUIStore } from "@/store/ui-store";
import { traefikQueries } from "@/hooks/traefik-queries";
import { resourcePollingOptions } from "@/hooks/refresh-policy";

export function useRouters() {
  const pollingInterval = useUIStore((s) => s.pollingInterval);
  const activeServerId = useUIStore((s) => s.activeServerId);
  return useQuery({ ...traefikQueries.routers(activeServerId), ...resourcePollingOptions(pollingInterval) });
}

export function useServices() {
  const pollingInterval = useUIStore((s) => s.pollingInterval);
  const activeServerId = useUIStore((s) => s.activeServerId);
  return useQuery({ ...traefikQueries.services(activeServerId), ...resourcePollingOptions(pollingInterval) });
}

export function useMiddlewares() {
  const pollingInterval = useUIStore((s) => s.pollingInterval);
  const activeServerId = useUIStore((s) => s.activeServerId);
  return useQuery({ ...traefikQueries.middlewares(activeServerId), ...resourcePollingOptions(pollingInterval) });
}

export function useEntrypoints() {
  const pollingInterval = useUIStore((s) => s.pollingInterval);
  const activeServerId = useUIStore((s) => s.activeServerId);
  return useQuery({ ...traefikQueries.entrypoints(activeServerId), ...resourcePollingOptions(pollingInterval) });
}

/** Which config file defines each Resource. Look files up with findResourceFile. */
export function useResourceFileMap() {
  const activeServerId = useUIStore((s) => s.activeServerId);
  return useQuery(traefikQueries.resourceMap(activeServerId));
}
