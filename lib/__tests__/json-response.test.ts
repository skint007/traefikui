import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { revalidatedJSON } from "../json-response";

const request = (etag?: string) => new NextRequest("http://ui/api/x", { headers: etag ? { "if-none-match": etag } : {} });

describe("revalidated JSON", () => {
  it("sends an unchanged answer only once", async () => {
    const first = revalidatedJSON(request(), [{ name: "a" }]);
    expect(await first.json()).toEqual([{ name: "a" }]);
    const etag = first.headers.get("etag")!;
    const second = revalidatedJSON(request(etag), [{ name: "a" }]);
    expect(second.status).toBe(304);
    expect(await second.text()).toBe("");
    expect(revalidatedJSON(request(etag), [{ name: "b" }]).status).toBe(200);
  });

  it("keeps answers out of shared caches", () => {
    expect(revalidatedJSON(request(), []).headers.get("cache-control")).toBe("private, no-cache");
  });
});
