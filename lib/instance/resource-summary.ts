import type { ResourceKind } from "@/lib/config/resource-files";
import { publicMessage } from "@/lib/error-response";
import { middlewareType, type ResourceByKind } from "@/lib/traefik/resources";
import type { Snapshot } from "./snapshots";

/** What Global Overview shows about one Resource. */
export interface ResourceSummary {
  name: string;
  status?: string;
  provider?: string;
  /** The rule of a router, or the type of a service or middleware. */
  detail?: string;
}

/** The Resources of one Instance. Each kind loads and fails on its own. */
export type InstanceResources = {
  /** Null for the local Instance. */
  serverId: string | null;
  name: string;
} & Record<ResourceKind, ResourceList>;

/** Data can be older than the error beside it. */
export interface ResourceList {
  data?: ResourceSummary[];
  error?: string;
  pending?: true;
}

const detail: { [K in ResourceKind]: (resource: ResourceByKind[K]) => string | undefined } = {
  router: (router) => router.rule,
  service: (service) => service.type ?? "loadbalancer",
  middleware: middlewareType,
};

export function summarize<K extends ResourceKind>(
  kind: K,
  { data, error, pending }: Snapshot<ResourceByKind[K][]>,
): ResourceList {
  return {
    ...(pending && { pending }),
    ...(error !== undefined && { error: publicMessage(error, `Failed to fetch ${kind}s`) }),
    data: data?.map((resource) => ({
      name: resource.name ?? "unknown",
      status: resource.status,
      provider: resource.provider,
      detail: detail[kind](resource),
    })),
  };
}
