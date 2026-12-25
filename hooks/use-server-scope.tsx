"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useHydrated } from "@/hooks/use-hydrated";
import { useServers } from "@/hooks/use-servers";
import { resolveServer, type ServerScope } from "@/lib/server-scope";
import { useUIStore } from "@/store/ui-store";

const ScopeContext = createContext<ServerScope | null>(null);

/** Works out the active server once for the whole dashboard. */
export function ServerScopeProvider({ children }: { children: ReactNode }) {
  // Before hydration the stored choice is unknown, and guessing would query the wrong server.
  const hydrated = useHydrated();
  const choice = useUIStore((s) => s.activeServerId);
  const { data: servers, isError: failed } = useServers();
  const scope = hydrated ? resolveServer(choice, { servers, failed }) : null;
  const known = scope !== null;
  const serverId = scope?.serverId ?? null;
  const value = useMemo(() => known ? { serverId } : null, [known, serverId]);

  return <ScopeContext.Provider value={value}>{children}</ScopeContext.Provider>;
}

/** Renders its children once the active server is known. */
export function WithServerScope({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  return useContext(ScopeContext) ? children : fallback;
}

/** The active server. It always exists, or is null for the local Instance. */
export function useServerScope(): ServerScope {
  const scope = useContext(ScopeContext);
  if (!scope) throw new Error("useServerScope needs WithServerScope above it");
  return scope;
}
