import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { operationHandler } from "../handler";
import type { Instance } from "../instance";
import { PublicError } from "@/lib/public-error";

const run = vi.fn();
const authorize = vi.fn();
const instanceFor = vi.fn();
const handler = operationHandler("config", { authorize, instanceFor });
const call = async (operation: string, init?: { method?: string; body?: unknown; query?: string }) => {
  const response = await handler(
    new NextRequest(`http://ui/api/config/${operation}${init?.query ?? ""}`, {
      method: init?.method ?? "GET",
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    }),
    { params: Promise.resolve({ operation }) },
  );
  return { status: response.status, body: await response.json() };
};

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  run.mockReset().mockResolvedValue({ success: true });
  authorize.mockReset().mockResolvedValue(null);
  instanceFor.mockReset().mockReturnValue({ run } as unknown as Instance);
});

describe("operation handler", () => {
  it("passes the checked input to the chosen instance", async () => {
    await call("write", { method: "POST", body: { filePath: "a.yaml", content: "a: 1", serverId: "b", extra: true } });
    expect(instanceFor).toHaveBeenCalledWith("b");
    expect(run).toHaveBeenCalledWith("config/write", { filePath: "a.yaml", content: "a: 1" }, expect.any(AbortSignal));
    await call("read", { query: "?path=a.yaml" });
    expect(instanceFor).toHaveBeenLastCalledWith(null);
    expect(run).toHaveBeenLastCalledWith("config/read", { path: "a.yaml" }, expect.any(AbortSignal));
  });

  it("stops at a refused caller before reading any input", async () => {
    authorize.mockImplementation(async () => NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
    expect(await call("write", { method: "POST", body: "not even an object" })).toMatchObject({ status: 401 });
    expect((await call("format")).status).toBe(401);
    expect(instanceFor).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("rejects bad input, unknown operations and the wrong method", async () => {
    expect(await call("write", { method: "POST", body: { filePath: 5 } })).toMatchObject({
      status: 400, body: { code: "invalid-request", error: expect.stringContaining("filePath") },
    });
    expect((await call("read")).status).toBe(400);
    expect((await call("format", { method: "POST", body: {} })).status).toBe(404);
    expect((await call("constructor")).status).toBe(404);
    expect((await call("delete")).status).toBe(405);
    expect(run).not.toHaveBeenCalled();
  });

  it("shows expected failures and hides the rest", async () => {
    run.mockRejectedValueOnce(new PublicError("exists", 'File "a.yaml" already exists'));
    expect(await call("list")).toEqual({ status: 409, body: { code: "exists", error: 'File "a.yaml" already exists' } });
    run.mockRejectedValueOnce(new Error("connect ECONNREFUSED 10.0.0.5"));
    expect(await call("list")).toEqual({ status: 500, body: { error: "Failed to list config files" } });
  });
});
