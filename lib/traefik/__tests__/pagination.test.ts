import { createServer } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Mirrors Traefik's own contract (pkg/api/criterion.go): 100 items by default,
// X-Next-Page names the following page, and the last page points back to 1.
const TOTAL = 2_350;
let fixture: ReturnType<typeof createServer>;
let failFromPage = Infinity;

beforeEach(async () => {
  failFromPage = Infinity;
  fixture = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://fixture");
    const perPage = Number(url.searchParams.get("per_page") ?? 100);
    const page = Number(url.searchParams.get("page") ?? 1);
    if (page >= failFromPage) {
      response.writeHead(503).end("offline");
      return;
    }
    const start = (page - 1) * perPage;
    const items = Array.from(
      { length: Math.max(0, Math.min(perPage, TOTAL - start)) },
      (_, index) => ({ name: `item-${start + index}@file` }),
    );
    response.setHeader("X-Next-Page", String(page * perPage < TOTAL ? page + 1 : 1));
    response.end(JSON.stringify(items));
  });
  await new Promise<void>((resolve) => fixture.listen(0, "127.0.0.1", resolve));
  const address = fixture.address();
  if (!address || typeof address === "string") throw new Error("No fixture port");
  vi.stubEnv("TRAEFIK_API_URL", `http://127.0.0.1:${address.port}`);
});

afterEach(async () => {
  fixture.closeAllConnections();
  await new Promise<void>((resolve) => fixture.close(() => resolve()));
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("paginated Traefik lists", () => {
  it.each(["getRouters", "getServices", "getMiddlewares", "getEntrypoints"] as const)(
    "%s returns every item in order, past Traefik's default page size",
    async (list) => {
      const client = await import("@/lib/traefik/client");
      const items = await client[list]();
      expect(items).toHaveLength(2_350);
      expect(items[0].name).toBe("item-0@file");
      expect(items[2_349].name).toBe("item-2349@file");
    },
  );

  it("fails instead of returning a partial list when a later page fails", async () => {
    failFromPage = 2;
    const { getRouters } = await import("@/lib/traefik/client");
    await expect(getRouters()).rejects.toThrow("503");
  });
});
