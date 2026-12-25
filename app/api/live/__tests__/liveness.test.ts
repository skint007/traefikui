import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { middleware } from "@/middleware";

const request = (path: string) => new NextRequest(`http://localhost:3000${path}`);

afterEach(() => vi.unstubAllEnvs());

describe("container liveness", () => {
  it.each(["agent", "master"])("reaches the liveness route without credentials in %s mode", async (mode) => {
    vi.stubEnv("TRAEFIKUI_MODE", mode);
    expect(middleware(request("/api/live")).headers.get("x-middleware-next")).toBe("1");
    const { GET } = await import("@/app/api/live/route");
    expect(GET().status).toBe(200);
  });

  it("still hides every other non-agent path in agent mode", () => {
    vi.stubEnv("TRAEFIKUI_MODE", "agent");
    for (const path of ["/", "/api/live/other", "/api/servers", "/config"]) {
      expect(middleware(request(path)).status, path).toBe(404);
    }
  });
});
