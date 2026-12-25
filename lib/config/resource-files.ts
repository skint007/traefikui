export type ResourceKind = "router" | "service" | "middleware";

/** Config file paths by Resource. A router and a service may share a name. */
export type ResourceFileMap = Record<string, string>;

export function resourceFileKey(kind: ResourceKind, name: string): string {
  return `${kind}:${name}`;
}

/** The file that defines a Resource, such as router "app@file". */
export function findResourceFile(
  files: ResourceFileMap | undefined,
  kind: ResourceKind,
  name: string | undefined,
): string | undefined {
  if (!files || !name) return undefined;
  const found = files[resourceFileKey(kind, name)];
  if (found) return found;
  // Agents before 1.1 send keys without a kind.
  const [firstKey] = Object.keys(files).slice(0, 1);
  return firstKey && !/^(router|service|middleware):/.test(firstKey) ? files[name] : undefined;
}
