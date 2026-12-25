import { withRequestDeadline } from "@/lib/request-deadline";
import type {
  TraefikRouter,
  TraefikService,
  TraefikMiddleware,
  TraefikEntrypoint,
  TraefikOverview,
} from "./types";

const TRAEFIK_API_URL =
  process.env.TRAEFIK_API_URL ?? "http://localhost:8080";

// Traefik returns 100 items per page unless asked for more.
const LIST_PAGE_SIZE = 1_000;

async function requestTraefik(path: string, signal: AbortSignal): Promise<Response> {
  const res = await fetch(`${TRAEFIK_API_URL}/api${path}`, {
    cache: "no-store",
    signal,
  });

  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(
      `Traefik API error: ${res.status} ${res.statusText} for ${path}`
    );
  }

  return res;
}

async function fetchTraefik<T>(path: string, incomingSignal?: AbortSignal): Promise<T> {
  return withRequestDeadline(
    async (signal) => (await requestTraefik(path, signal)).json(),
    { signal: incomingSignal },
  );
}

/** Reads every page under one deadline. A failed page fails the whole list. */
async function fetchTraefikList<T>(path: string, incomingSignal?: AbortSignal): Promise<T[]> {
  return withRequestDeadline(async (signal) => {
    const items: T[] = [];
    let page = 1;
    while (true) {
      const res = await requestTraefik(`${path}?per_page=${LIST_PAGE_SIZE}&page=${page}`, signal);
      items.push(...((await res.json()) as T[]));
      // The last page points back to page 1.
      const next = Number(res.headers.get("X-Next-Page"));
      if (!(next > page)) return items;
      page = next;
    }
  }, { signal: incomingSignal });
}

export async function getRouters(signal?: AbortSignal): Promise<TraefikRouter[]> {
  return fetchTraefikList<TraefikRouter>("/http/routers", signal);
}

export async function getRouter(
  name: string,
  signal?: AbortSignal,
): Promise<TraefikRouter> {
  return fetchTraefik<TraefikRouter>(
    `/http/routers/${encodeURIComponent(name)}`,
    signal,
  );
}

export async function getServices(signal?: AbortSignal): Promise<TraefikService[]> {
  return fetchTraefikList<TraefikService>("/http/services", signal);
}

export async function getService(
  name: string,
  signal?: AbortSignal,
): Promise<TraefikService> {
  return fetchTraefik<TraefikService>(
    `/http/services/${encodeURIComponent(name)}`,
    signal,
  );
}

export async function getMiddlewares(signal?: AbortSignal): Promise<TraefikMiddleware[]> {
  return fetchTraefikList<TraefikMiddleware>("/http/middlewares", signal);
}

export async function getMiddleware(
  name: string,
  signal?: AbortSignal,
): Promise<TraefikMiddleware> {
  return fetchTraefik<TraefikMiddleware>(
    `/http/middlewares/${encodeURIComponent(name)}`,
    signal,
  );
}

export async function getEntrypoints(signal?: AbortSignal): Promise<TraefikEntrypoint[]> {
  return fetchTraefikList<TraefikEntrypoint>("/entrypoints", signal);
}

export async function getOverview(signal?: AbortSignal): Promise<TraefikOverview> {
  return fetchTraefik<TraefikOverview>("/overview", signal);
}
