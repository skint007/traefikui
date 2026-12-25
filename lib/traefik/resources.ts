import type { ResourceKind } from "@/lib/config/resource-files";
import type { TraefikMiddleware, TraefikRouter, TraefikService } from "./types";

export interface ResourceByKind {
  router: TraefikRouter;
  service: TraefikService;
  middleware: TraefikMiddleware;
}

export type Resource = ResourceByKind[ResourceKind];

// Much faster than localeCompare on long lists, with the same order.
const { compare } = new Intl.Collator();
export { compare as compareText };

/** File resources first, because those can be edited here. Then by provider and name. */
export function sortByProviderThenName<T extends { provider?: string; name?: string }>(resources: T[]): T[] {
  return [...resources].sort((a, b) => {
    const [providerA, providerB] = [a.provider ?? "", b.provider ?? ""];
    if (providerA !== providerB) {
      if (providerA === "file") return -1;
      if (providerB === "file") return 1;
      return compare(providerA, providerB);
    }
    return compare(a.name ?? "", b.name ?? "");
  });
}

const MIDDLEWARE_TYPES = [
  "addPrefix",
  "stripPrefix",
  "headers",
  "ipAllowList",
  "redirectScheme",
  "redirectRegex",
  "basicAuth",
  "rateLimit",
  "compress",
  "chain",
] as const;

/** Traefik versions that send no type still name the middleware by its settings. */
export function middlewareType(middleware: TraefikMiddleware): string {
  return middleware.type ?? MIDDLEWARE_TYPES.find((type) => middleware[type]) ?? "unknown";
}
