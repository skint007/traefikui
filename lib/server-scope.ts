export interface ServerScope {
  /** The Server to show. Null means the local Instance. */
  serverId: string | null;
}

interface KnownServers {
  /** Undefined until the list has loaded. */
  servers?: readonly { id: string; isDefault: boolean }[];
  /** The list could not be loaded. */
  failed?: boolean;
}

/**
 * Decides which Instance to show from the stored choice: a Server id, null for
 * local, or undefined when this browser never chose. Returns null while the
 * answer still depends on the server list.
 */
export function resolveServer(
  choice: string | null | undefined,
  { servers, failed = false }: KnownServers,
): ServerScope | null {
  if (choice === null) return { serverId: null };
  if (!servers) {
    // Trust a stored id until the list says otherwise. That avoids a wait on every load.
    if (choice !== undefined) return { serverId: choice };
    return failed ? { serverId: null } : null;
  }
  if (choice !== undefined && servers.some((server) => server.id === choice)) return { serverId: choice };
  return { serverId: servers.find((server) => server.isDefault)?.id ?? null };
}
