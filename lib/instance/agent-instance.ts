import { PublicError } from "@/lib/public-error";
import { proxyToAgent } from "@/lib/server-proxy";
import { operations, type Instance, type OperationInput } from "./instance";

/** A remote Traefik, reached through its Agent. */
export function agentInstance(serverId: string): Instance {
  const instance: Instance = {
    async run(name, input, signal) {
      const { method } = operations[name];
      if (name === "config/write") {
        const { filePath, ifAbsent } = input as OperationInput<"config/write">;
        // Older agents ignore ifAbsent and would replace the file.
        if (ifAbsent && (await instance.run("config/list", {}, signal)).includes(filePath)) {
          throw new PublicError("exists", `File "${filePath}" already exists`);
        }
      }
      if (method === "POST") {
        return proxyToAgent(serverId, `/${name}`, { signal, method, body: input });
      }
      const query = new URLSearchParams(input as Record<string, string>).toString();
      return proxyToAgent(serverId, `/${name}${query ? `?${query}` : ""}`, { signal });
    },
  };
  return instance;
}
