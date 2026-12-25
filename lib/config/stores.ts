import * as path from "node:path";
import * as yaml from "yaml";
import { createFileStore, type StoredFile } from "./file-store";
import { getResourceFileMap, invalidateResourceFileMap } from "./resource-map-cache";
import { resourceFileKey, type ResourceFileMap } from "./resource-files";

const CONFIG_DIR = process.env.CONFIG_DIR ?? "/traefik-config";
const DATA_DIR = process.env.DATABASE_URL?.replace("file:", "").replace(/\/[^/]+$/, "") ?? "./data";

/** The live config directory that Traefik watches. */
export const configStore = createFileStore({
  root: CONFIG_DIR,
  recursive: true,
  requireValidYaml: true,
  onChange: () => invalidateResourceFileMap(CONFIG_DIR),
});

/** Templates may hold placeholders that are not valid YAML yet. */
export const templateStore = createFileStore({
  root: path.join(DATA_DIR, "templates"),
  recursive: false,
});

/** A config file with its parsed form, which is absent when the YAML is broken. */
export async function readConfig(
  file: string,
): Promise<StoredFile & { parsed?: unknown; invalid?: boolean }> {
  const stored = await configStore.read(file);
  try {
    return { ...stored, parsed: yaml.parse(stored.content) };
  } catch {
    return { ...stored, invalid: true };
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function buildResourceFiles(): Promise<ResourceFileMap> {
  const files = await configStore.list();
  const contents = await Promise.all(files.map(async (file) => {
    // Files that vanish or cannot be parsed define no Resources.
    const parsed = await readConfig(file).then((config) => config.parsed, () => undefined);
    return isRecord(parsed) && isRecord(parsed.http) ? parsed.http : {};
  }));

  const map: ResourceFileMap = {};
  contents.forEach((http, index) => {
    for (const kind of ["router", "service", "middleware"] as const) {
      const section = http[`${kind}s`];
      if (!isRecord(section)) continue;
      for (const name of Object.keys(section)) map[resourceFileKey(kind, `${name}@file`)] = files[index];
    }
  });
  return map;
}

/** Which config file defines each Resource. Cached until a config file changes. */
export function resourceFiles(): Promise<ResourceFileMap> {
  return getResourceFileMap(CONFIG_DIR, buildResourceFiles);
}
