import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { NextRequest } from "next/server";
import { watch } from "chokidar";
import { ResourceFileMapCache } from "../resource-map-cache";

vi.mock("chokidar", async (importOriginal) => {
  const actual = await importOriginal<typeof import("chokidar")>();
  return { ...actual, watch: vi.fn(actual.watch) };
});

vi.mock("@/lib/require-session", () => ({
  requireSession: async () => ({ user: { id: "cache-test" } }),
}));
vi.mock("@/lib/server-proxy", () => ({
  proxyToAgent: vi.fn(),
}));

function config(name: string) {
  return `http:\n  routers:\n    ${name}: {}\n  services:\n    ${name}-service: {}\n  middlewares:\n    ${name}-middleware: {}\n`;
}

function mapping(name: string, file: string) {
  return {
    [`router:${name}@file`]: file,
    [`service:${name}-service@file`]: file,
    [`middleware:${name}-middleware@file`]: file,
  };
}

describe("ResourceFileMapCache rebuild coordination", () => {
  it("shares a concurrent build and reuses its completed result", async () => {
    const cache = new ResourceFileMapCache();
    const pending = Promise.withResolvers<Record<string, string>>();
    const build = vi.fn(() => pending.promise);
    const callers = Array.from({ length: 8 }, () => cache.get(build));
    expect(build).toHaveBeenCalledTimes(1);
    const map = mapping("one", "one.yaml");
    pending.resolve(map);
    for (const result of await Promise.all(callers)) expect(result).toBe(map);
    expect(await cache.get(build)).toBe(map);
    expect(build).toHaveBeenCalledTimes(1);
  });

  it("retries an invalidated rebuild before returning or caching it", async () => {
    const cache = new ResourceFileMapCache();
    const pending = Promise.withResolvers<Record<string, string>>();
    const current = mapping("current", "current.yaml");
    const build = vi.fn<() => Promise<Record<string, string>>>()
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValue(current);
    const first = cache.get(build);
    cache.invalidate();
    const second = cache.get(build);
    pending.resolve(mapping("stale", "stale.yaml"));
    expect(await first).toBe(current);
    expect(await second).toBe(current);
    expect(await cache.get(build)).toBe(current);
    expect(build).toHaveBeenCalledTimes(2);
  });

  it("allows a failed rebuild to recover on the next read", async () => {
    const cache = new ResourceFileMapCache();
    const current = mapping("recovered", "recovered.yaml");
    const build = vi.fn<() => Promise<Record<string, string>>>()
      .mockRejectedValueOnce(new Error("temporary failure"))
      .mockResolvedValue(current);
    await expect(cache.get(build)).rejects.toThrow("temporary failure");
    expect(await cache.get(build)).toBe(current);
  });
});

describe("resource map with real config files", () => {
  let directory: string;

  beforeEach(async () => {
    vi.resetModules();
    directory = await fs.mkdtemp(path.join(os.tmpdir(), "traefikui-map-test-"));
    vi.stubEnv("CONFIG_DIR", directory);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AGENT_API_KEY", "test-api-key");
  });

  afterEach(async () => {
    await globalThis.traefikConfigWatchers?.get(directory)?.stop();
    globalThis.traefikConfigWatchers?.delete(directory);
    globalThis.traefikResourceFileMapCaches?.delete(directory);
    await fs.rm(directory, { recursive: true, force: true });
    vi.unstubAllEnvs();
  });

  it("invalidates immediately after create, edit, rename, duplicate, and delete", async () => {
    const helpers = await import("../stores");
    expect(await helpers.resourceFiles()).toEqual({});
    await helpers.configStore.save("one.yaml", config("one"));
    const first = await helpers.resourceFiles();
    expect(first).toEqual(mapping("one", "one.yaml"));
    expect(await helpers.resourceFiles()).toBe(first);
    await helpers.configStore.save("one.yaml", config("edited"));
    expect(await helpers.resourceFiles()).toEqual(mapping("edited", "one.yaml"));
    await helpers.configStore.move("one.yaml", "nested/renamed.yml");
    expect(await helpers.resourceFiles()).toEqual(mapping("edited", "nested/renamed.yml"));
    await helpers.configStore.copy("nested/renamed.yml", "z-copy.yaml");
    expect(await helpers.resourceFiles()).toEqual(mapping("edited", "z-copy.yaml"));
    await helpers.configStore.remove("z-copy.yaml");
    expect(await helpers.resourceFiles()).toEqual(mapping("edited", "nested/renamed.yml"));
    await helpers.configStore.remove("nested/renamed.yml");
    expect(await helpers.resourceFiles()).toEqual({});
  });

  it("rebuilds after files change while its watcher is stopped", async () => {
    const helpers = await import("../stores");
    const { getConfigWatcher } = await import("../../watcher");
    await helpers.configStore.save("one.yaml", config("one"));
    expect(await helpers.resourceFiles()).toEqual(mapping("one", "one.yaml"));
    await getConfigWatcher(directory).stop();
    await fs.writeFile(path.join(directory, "one.yaml"), config("changed-while-stopped"));
    expect(await helpers.resourceFiles()).toEqual(mapping("changed-while-stopped", "one.yaml"));
  });

  it("shares the watcher and map across production module reloads", async () => {
    const first = await import("../stores");
    const firstWatcher = await import("../../watcher");
    await first.configStore.save("one.yaml", config("one"));
    const map = await first.resourceFiles();
    vi.resetModules();
    const second = await import("../stores");
    const secondWatcher = await import("../../watcher");
    expect(secondWatcher.configWatcher).toBe(firstWatcher.configWatcher);
    expect(await second.resourceFiles()).toBe(map);
    await second.configStore.save("two.yaml", config("two"));
    expect(await first.resourceFiles()).toEqual({
      ...mapping("one", "one.yaml"), ...mapping("two", "two.yaml"),
    });
  });

  it("restarts after a transient watcher error and rereads changes missed during failure", async () => {
    const helpers = await import("../stores");
    await helpers.configStore.save("one.yaml", config("one"));
    expect(await helpers.resourceFiles()).toEqual(mapping("one", "one.yaml"));
    const result = vi.mocked(watch).mock.results.at(-1);
    expect(result?.type).toBe("return");
    if (!result || result.type !== "return") throw new Error("Watcher did not start");
    result.value.emit("error", new Error("Temporary watch capacity exhaustion"));
    await fs.writeFile(path.join(directory, "one.yaml"), config("recovered"));
    expect(await helpers.resourceFiles()).toEqual(mapping("recovered", "one.yaml"));
    expect(await helpers.resourceFiles()).toEqual(mapping("recovered", "one.yaml"));
  });

  it.each(["master", "agent"])("refreshes %s API results after external changes without SSE", async (mode) => {
    const route = mode === "master"
      ? await import("../../../app/api/config/[operation]/route")
      : await import("../../../app/api/agent/config/[operation]/route");
    const read = async () => {
      const request = new NextRequest(`http://localhost/api/${mode === "agent" ? "agent/" : ""}config/resource-map`, {
        headers: { "x-api-key": "test-api-key" },
      });
      const response = await route.GET(request, { params: Promise.resolve({ operation: "resource-map" }) });
      expect(response.status).toBe(200);
      return response.json();
    };
    await fs.writeFile(path.join(directory, "one.yaml"), config("one"));
    expect(await read()).toEqual(mapping("one", "one.yaml"));
    await fs.writeFile(path.join(directory, "one.yaml"), config("edited"));
    await expect.poll(read, { timeout: 5000 }).toEqual(mapping("edited", "one.yaml"));
    await fs.writeFile(path.join(directory, "one.yaml"), "http: [broken\n");
    await expect.poll(read, { timeout: 5000 }).toEqual({});
    await fs.writeFile(path.join(directory, "one.yaml"), config("recovered"));
    await expect.poll(read, { timeout: 5000 }).toEqual(mapping("recovered", "one.yaml"));
    await fs.mkdir(path.join(directory, "nested"));
    await fs.rename(path.join(directory, "one.yaml"), path.join(directory, "nested", "renamed.yml"));
    await expect.poll(read, { timeout: 5000 }).toEqual(mapping("recovered", "nested/renamed.yml"));
    await fs.writeFile(path.join(directory, "external.yaml"), config("external"));
    await expect.poll(read, { timeout: 5000 }).toEqual({
      ...mapping("external", "external.yaml"), ...mapping("recovered", "nested/renamed.yml"),
    });
    await fs.rm(path.join(directory, "nested"), { recursive: true });
    await fs.unlink(path.join(directory, "external.yaml"));
    await expect.poll(read, { timeout: 5000 }).toEqual({});
  });

  it("keeps a router and a service with the same name apart", async () => {
    await fs.writeFile(path.join(directory, "a.yaml"), "http:\n  routers:\n    app: {}\n");
    await fs.writeFile(path.join(directory, "b.yaml"), "http:\n  services:\n    app: {}\n");
    const { resourceFiles } = await import("../stores");
    expect(await resourceFiles()).toEqual({ "router:app@file": "a.yaml", "service:app@file": "b.yaml" });
  });

  it("skips invalid YAML and malformed resource shapes alongside valid files", async () => {
    await fs.writeFile(path.join(directory, "good.yaml"), config("good"));
    await fs.writeFile(path.join(directory, "bad.yaml"), "http: [broken\n");
    await fs.writeFile(path.join(directory, "shape.yaml"), "http:\n  routers: string\n  services: [one, two]\n");
    const { resourceFiles } = await import("../stores");
    expect(await resourceFiles()).toEqual(mapping("good", "good.yaml"));
  });
});
