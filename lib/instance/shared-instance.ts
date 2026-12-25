import { configWatcher } from "@/lib/watcher";
import { agentInstance } from "./agent-instance";
import { operations, type Instance, type OperationInput, type OperationName } from "./instance";
import { localInstance } from "./local-instance";
import { summarize, type InstanceResources } from "./resource-summary";
import { Snapshots } from "./snapshots";

const LOCAL = "local";
/** How long an overview waits for servers that have not answered yet. */
const OVERVIEW_WAIT_MS = 1_000;

declare global {
  var traefikSnapshots: Snapshots | undefined;
}

// Next.js can load this module once per route bundle. They must share one cache.
function sharedSnapshots(): Snapshots {
  if (!globalThis.traefikSnapshots) {
    const snapshots = globalThis.traefikSnapshots = new Snapshots();
    // Files can also be edited outside the app.
    configWatcher.subscribe(() => snapshots.changed(LOCAL));
  }
  return globalThis.traefikSnapshots;
}

const directInstance = (serverId: string | null) => serverId ? agentInstance(serverId) : localInstance;
const keyOf = (serverId: string | null) => serverId ? `server:${serverId}` : LOCAL;

/** An Instance whose Traefik state is shared between every tab and user. */
export function sharedInstance(serverId: string | null): Instance {
  const instance = directInstance(serverId);
  const key = keyOf(serverId);
  return {
    async run(name, input, signal) {
      if (name.startsWith("traefik/")) {
        // Others may be waiting for the same load, so one caller leaving cannot cancel it.
        return sharedSnapshots().get(key, name, () => instance.run(name, input));
      }
      if (operations[name].method === "GET") return instance.run(name, input, signal);
      try {
        return await instance.run(name, input, signal);
      } finally {
        // A change that timed out may still have been written.
        sharedSnapshots().changed(key);
      }
    },
  };
}

/** Reads every kind of Resource from one Instance without waiting long for any. */
export async function overviewOf(serverId: string | null, name: string): Promise<InstanceResources> {
  const instance = directInstance(serverId);
  const key = keyOf(serverId);
  const peek = <N extends OperationName>(operation: N, input: OperationInput<N>) =>
    sharedSnapshots().peek(key, operation, () => instance.run(operation, input), OVERVIEW_WAIT_MS);
  const [routers, services, middlewares] = await Promise.all([
    peek("traefik/routers", {}),
    peek("traefik/services", {}),
    peek("traefik/middlewares", {}),
  ]);
  return {
    serverId,
    name,
    router: summarize("router", routers),
    service: summarize("service", services),
    middleware: summarize("middleware", middlewares),
  };
}

/** Call when a Server is edited, removed or answers again. */
export function forgetServer(serverId: string) {
  sharedSnapshots().forget(keyOf(serverId));
}
