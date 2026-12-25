"use client";

import { useQuery } from "@tanstack/react-query";
import { useServerScope } from "@/hooks/use-server-scope";
import { useUIStore } from "@/store/ui-store";
import { traefikQueries } from "@/hooks/traefik-queries";
import { resourcePollingOptions } from "@/hooks/refresh-policy";

export function useRouters() {
  const pollingInterval = useUIStore((s) => s.pollingInterval);
  const { serverId } = useServerScope();
  return useQuery({ ...traefikQueries.routers(serverId), ...resourcePollingOptions(pollingInterval) });
}

export function useServices() {
  const pollingInterval = useUIStore((s) => s.pollingInterval);
  const { serverId } = useServerScope();
  return useQuery({ ...traefikQueries.services(serverId), ...resourcePollingOptions(pollingInterval) });
}

export function useMiddlewares() {
  const pollingInterval = useUIStore((s) => s.pollingInterval);
  const { serverId } = useServerScope();
  return useQuery({ ...traefikQueries.middlewares(serverId), ...resourcePollingOptions(pollingInterval) });
}

export function useEntrypoints() {
  const pollingInterval = useUIStore((s) => s.pollingInterval);
  const { serverId } = useServerScope();
  return useQuery({ ...traefikQueries.entrypoints(serverId), ...resourcePollingOptions(pollingInterval) });
}

/** Which config file defines each Resource. Look files up with findResourceFile. */
export function useResourceFileMap() {
  const { serverId } = useServerScope();
  return useQuery(traefikQueries.resourceMap(serverId));
}
