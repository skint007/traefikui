import { requireAgentAuth } from "@/lib/agent-middleware";
import { operationHandler } from "./handler";
import { localInstance } from "./local-instance";

/** Serves the Master. An Agent only ever acts on its own Instance. */
export const agentHandler = (group: "config" | "traefik") => operationHandler(group, {
  authorize: async (request) => requireAgentAuth(request),
  instanceFor: () => localInstance,
});
