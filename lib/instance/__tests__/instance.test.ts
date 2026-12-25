import { createServer, type Server } from "node:http";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import Database from "better-sqlite3";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Instance } from "../instance";

// The same behaviour must hold whether an Instance is local or behind an Agent.
// The agent case crosses real HTTP, the real agent routes, and a real server row.
const API_KEY = "contract-key";
let directory: string;
let configs: string;
let servers: Server[] = [];
let instances: Record<"local" | "agent" | "oldAgent", Instance>;
let oldAgentPosts: string[];
let traefikRequests: string[] = [];

const listen = async (server: Server, host: string) => {
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, host, resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No port");
  return address.port;
};

beforeAll(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), "traefikui-instance-"));
  configs = path.join(directory, "config");
  await fs.mkdir(configs);

  const traefikPort = await listen(createServer((request, response) => {
    traefikRequests.push(request.url?.split("?")[0] ?? "");
    if (request.url?.includes("middlewares")) response.writeHead(500).end("internal details");
    else response.end(JSON.stringify([{ name: "app@file" }]));
  }), "127.0.0.1");
  vi.stubEnv("TRAEFIK_API_URL", `http://127.0.0.1:${traefikPort}`);
  vi.stubEnv("CONFIG_DIR", configs);
  vi.stubEnv("AGENT_API_KEY", API_KEY);
  vi.stubEnv("TRAEFIKUI_MODE", "master");
  vi.stubEnv("TRAEFIKUI_STRICT_SSRF", "0");
  const databasePath = path.join(directory, "test.db");
  vi.stubEnv("DATABASE_URL", `file:${databasePath}`);

  // SSRF checks reject loopback, so agents listen on a real LAN address.
  const host = Object.values(os.networkInterfaces()).flat()
    .find((address) => address?.family === "IPv4" && !address.internal)?.address;
  if (!host) throw new Error("A LAN address is required");
  const configRoute = await import("@/app/api/agent/config/[operation]/route");
  const traefikRoute = await import("@/app/api/agent/traefik/[operation]/route");
  const agentPort = await listen(createServer((incoming, outgoing) => {
    void (async () => {
      const chunks: Buffer[] = [];
      for await (const chunk of incoming) chunks.push(chunk as Buffer);
      const url = new URL(incoming.url ?? "/", `http://${host}`);
      const [, , , group, operation] = url.pathname.split("/");
      const method = incoming.method as "GET" | "POST";
      const route = group === "config" ? configRoute : traefikRoute;
      const response = await route[method](
        new NextRequest(url, {
          method,
          headers: incoming.headers as Record<string, string>,
          body: method === "POST" ? Buffer.concat(chunks) : undefined,
        }),
        { params: Promise.resolve({ operation }) },
      );
      outgoing.writeHead(response.status).end(await response.text());
    })();
  }), host);

  // What agents answered before errors had codes.
  oldAgentPosts = [];
  const oldAgentPort = await listen(createServer((request, response) => {
    if (request.url?.endsWith("/config/list")) response.end(JSON.stringify(["live.yaml"]));
    else if (request.method === "POST" && !request.url?.endsWith("/rename")) {
      oldAgentPosts.push(request.url ?? "");
      response.end(JSON.stringify({ success: true }));
    } else response.writeHead(500).end(JSON.stringify({ error: "Failed to rename config file" }));
  }), host);

  const sqlite = new Database(databasePath);
  sqlite.exec(`CREATE TABLE server (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, url TEXT NOT NULL, api_key TEXT NOT NULL,
    is_default INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'unknown',
    last_seen INTEGER, created_at INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL DEFAULT 0
  )`);
  const insert = sqlite.prepare("INSERT INTO server (id, name, url, api_key) VALUES (?, ?, ?, ?)");
  insert.run("agent", "Agent", `http://${host}:${agentPort}`, API_KEY);
  insert.run("old-agent", "Old agent", `http://${host}:${oldAgentPort}`, API_KEY);
  sqlite.close();

  const { localInstance } = await import("../local-instance");
  const { agentInstance } = await import("../agent-instance");
  instances = { local: localInstance, agent: agentInstance("agent"), oldAgent: agentInstance("old-agent") };
});

afterAll(async () => {
  await globalThis.traefikConfigWatchers?.get(configs)?.stop();
  for (const server of servers) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
  servers = [];
  vi.unstubAllEnvs();
  await fs.rm(directory, { recursive: true, force: true });
});

beforeEach(async () => {
  for (const name of await fs.readdir(configs)) await fs.rm(path.join(configs, name), { recursive: true });
});

describe.each(["local", "agent"] as const)("%s instance", (kind) => {
  it("manages config files", async () => {
    const instance = instances[kind];
    const { revision } = await instance.run("config/write", { filePath: "a b.yaml", content: "a: 1\n", ifAbsent: true });
    expect(await instance.run("config/read", { path: "a b.yaml" })).toEqual({
      content: "a: 1\n", revision, parsed: { a: 1 },
    });
    await instance.run("config/rename", { oldPath: "a b.yaml", newPath: "web.yaml" });
    await instance.run("config/duplicate", { sourcePath: "web.yaml", destPath: "copy.yaml" });
    expect(await instance.run("config/list", {})).toEqual(["copy.yaml", "web.yaml"]);
    await instance.run("config/delete", { filePath: "copy.yaml" });
    expect(await instance.run("config/list", {})).toEqual(["web.yaml"]);
  });

  it("names every expected failure", async () => {
    const instance = instances[kind];
    await fs.writeFile(path.join(configs, "live.yaml"), "live: 1\n");
    await expect(instance.run("config/write", { filePath: "live.yaml", content: "", ifAbsent: true }))
      .rejects.toMatchObject({ code: "exists", message: 'File "live.yaml" already exists' });
    await expect(instance.run("config/write", { filePath: "live.yaml", content: "a: 1", expectedRevision: "stale" }))
      .rejects.toMatchObject({ code: "conflict" });
    await expect(instance.run("config/write", { filePath: "live.yaml", content: "a: [" }))
      .rejects.toMatchObject({ code: "invalid-yaml", message: expect.stringContaining("line 1") });
    await expect(instance.run("config/read", { path: "gone.yaml" })).rejects.toMatchObject({ code: "not-found" });
    await expect(instance.run("config/read", { path: "../x.yaml" })).rejects.toMatchObject({ code: "invalid-path" });
  });

  it("maps resources to files and reads Traefik", async () => {
    const instance = instances[kind];
    await instance.run("config/write", { filePath: "r.yaml", content: "http:\n  routers:\n    app: {}\n" });
    expect(await instance.run("config/resource-map", {})).toEqual({ "router:app@file": "r.yaml" });
    expect(await instance.run("traefik/routers", {})).toEqual([{ name: "app@file" }]);
    await expect(instance.run("traefik/middlewares", {})).rejects.not.toHaveProperty("code", "not-found");
  });
});

describe("a shared instance", () => {
  it("answers many tabs with one Traefik request, until the config changes", async () => {
    const { sharedInstance } = await import("../shared-instance");
    traefikRequests = [];
    // Each tab builds its own instance object. Only the cache is shared.
    const tabs = Array.from({ length: 5 }, () => sharedInstance("agent").run("traefik/routers", {}));
    expect(await Promise.all(tabs)).toEqual(Array(5).fill([{ name: "app@file" }]));
    expect(traefikRequests).toEqual(["/api/http/routers"]);
    await sharedInstance("agent").run("config/write", { filePath: "x.yaml", content: "a: 1" });
    await sharedInstance("agent").run("traefik/routers", {});
    expect(traefikRequests).toHaveLength(2);
  });

  it("summarizes each kind on its own and hides internal errors", async () => {
    const { overviewOf } = await import("../shared-instance");
    expect(await overviewOf("agent", "Agent")).toEqual({
      serverId: "agent",
      name: "Agent",
      router: { data: [{ name: "app@file" }] },
      service: { data: [{ name: "app@file", detail: "loadbalancer" }] },
      middleware: { error: "Failed to fetch middlewares" },
    });
    expect(await overviewOf("deleted", "Gone")).toMatchObject({ router: { error: "Server not found" } });
  });
});

describe("an older agent", () => {
  it("cannot be made to replace a file by creating one", async () => {
    await expect(instances.oldAgent.run("config/write", { filePath: "live.yaml", content: "", ifAbsent: true }))
      .rejects.toMatchObject({ code: "exists" });
    expect(oldAgentPosts).toEqual([]);
    await instances.oldAgent.run("config/write", { filePath: "new.yaml", content: "", ifAbsent: true });
    expect(oldAgentPosts).toEqual(["/api/agent/config/write"]);
  });

  it("fails without a code, so its message is not shown", async () => {
    const error = await instances.oldAgent
      .run("config/rename", { oldPath: "a.yaml", newPath: "b.yaml" }).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toHaveProperty("code");
  });
});
