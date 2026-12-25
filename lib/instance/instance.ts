import { z } from "zod";
import type { StoredFile } from "@/lib/config/file-store";
import type { ResourceFileMap } from "@/lib/config/resource-files";
import type {
  TraefikEntrypoint,
  TraefikMiddleware,
  TraefikOverview,
  TraefikRouter,
  TraefikService,
} from "@/lib/traefik/types";

const nothing = z.object({});
const file = z.string().min(1);

/**
 * Everything an Instance can do. The name is also the path under /api and
 * /api/agent. Agents are upgraded separately, so only add optional inputs.
 */
export const operations = {
  "config/list": { method: "GET", input: nothing, action: "list config files" },
  "config/read": { method: "GET", input: z.object({ path: file }), action: "read config file" },
  "config/resource-map": { method: "GET", input: nothing, action: "build resource map" },
  "config/write": {
    method: "POST",
    input: z.object({
      filePath: file,
      content: z.string(),
      /** Fail if the file exists. */
      ifAbsent: z.boolean().optional(),
      /** Fail if the file is no longer this revision. */
      expectedRevision: z.string().optional(),
    }),
    action: "write config file",
  },
  "config/rename": { method: "POST", input: z.object({ oldPath: file, newPath: file }), action: "rename config file" },
  "config/duplicate": { method: "POST", input: z.object({ sourcePath: file, destPath: file }), action: "duplicate config file" },
  "config/delete": { method: "POST", input: z.object({ filePath: file }), action: "delete config file" },
  "traefik/routers": { method: "GET", input: nothing, action: "fetch routers" },
  "traefik/services": { method: "GET", input: nothing, action: "fetch services" },
  "traefik/middlewares": { method: "GET", input: nothing, action: "fetch middlewares" },
  "traefik/entrypoints": { method: "GET", input: nothing, action: "fetch entrypoints" },
  "traefik/overview": { method: "GET", input: nothing, action: "fetch overview" },
} as const;

export type OperationName = keyof typeof operations;
export type OperationInput<N extends OperationName> = z.infer<(typeof operations)[N]["input"]>;

type Done = { success: true };

export interface OperationOutput {
  "config/list": string[];
  "config/read": StoredFile & { parsed?: unknown; invalid?: boolean };
  "config/resource-map": ResourceFileMap;
  /** Older agents send no revision. */
  "config/write": Done & { revision?: string };
  "config/rename": Done;
  "config/duplicate": Done;
  "config/delete": Done;
  "traefik/routers": TraefikRouter[];
  "traefik/services": TraefikService[];
  "traefik/middlewares": TraefikMiddleware[];
  "traefik/entrypoints": TraefikEntrypoint[];
  "traefik/overview": TraefikOverview;
}

/** One Traefik installation, local or behind an Agent. Expected failures are PublicErrors. */
export interface Instance {
  run<N extends OperationName>(
    name: N,
    input: OperationInput<N>,
    signal?: AbortSignal,
  ): Promise<OperationOutput[N]>;
}

export function isOperation(name: string): name is OperationName {
  return Object.hasOwn(operations, name);
}
