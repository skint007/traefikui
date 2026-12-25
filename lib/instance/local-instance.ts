import { configStore, readConfig, resourceFiles } from "@/lib/config/stores";
import {
  getEntrypoints,
  getMiddlewares,
  getOverview,
  getRouters,
  getServices,
} from "@/lib/traefik/client";
import type { Instance, OperationInput, OperationName, OperationOutput } from "./instance";

const done = { success: true } as const;

const implementation: {
  [N in OperationName]: (input: OperationInput<N>, signal?: AbortSignal) => Promise<OperationOutput[N]>;
} = {
  "config/list": () => configStore.list(),
  "config/read": ({ path }) => readConfig(path),
  "config/resource-map": () => resourceFiles(),
  "config/write": async ({ filePath, content, ifAbsent, expectedRevision }) => {
    const { revision } = ifAbsent
      ? await configStore.create(filePath, content)
      : await configStore.save(filePath, content, { expectedRevision });
    return { ...done, revision };
  },
  "config/rename": async ({ oldPath, newPath }) => {
    await configStore.move(oldPath, newPath);
    return done;
  },
  "config/duplicate": async ({ sourcePath, destPath }) => {
    await configStore.copy(sourcePath, destPath);
    return done;
  },
  "config/delete": async ({ filePath }) => {
    await configStore.remove(filePath);
    return done;
  },
  "traefik/routers": (_input, signal) => getRouters(signal),
  "traefik/services": (_input, signal) => getServices(signal),
  "traefik/middlewares": (_input, signal) => getMiddlewares(signal),
  "traefik/entrypoints": (_input, signal) => getEntrypoints(signal),
  "traefik/overview": (_input, signal) => getOverview(signal),
};

/** The Traefik beside this process. Agents expose this same Instance. */
export const localInstance: Instance = {
  run: (name, input, signal) => implementation[name](input, signal),
};
