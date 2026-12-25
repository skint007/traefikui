import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configFiles, fileActions, templateFiles } from "@/hooks/file-source";

let client: QueryClient;
let disk: Map<string, string>;
let posts: { path: string; body: Record<string, unknown> }[];
let failWith: { status: number; error: string; code?: string } | null;

// A small in-memory server behind the browser's real HTTP calls.
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  disk = new Map([["app.yml", "old: 1"]]);
  posts = [];
  failWith = null;
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://ui");
    const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (failWith) return reply({ error: failWith.error, code: failWith.code }, failWith.status);
    if (init?.method === "POST") {
      const body = JSON.parse(String(init.body));
      posts.push({ path: url.pathname, body });
      if (url.pathname.endsWith("/write")) disk.set(body.filePath, body.content);
      if (url.pathname.endsWith("/delete")) disk.delete(body.filePath);
      if (url.pathname.endsWith("/rename")) {
        disk.set(body.newPath, disk.get(body.oldPath)!);
        disk.delete(body.oldPath);
      }
      return reply({ success: true, revision: "r2" });
    }
    if (url.pathname.endsWith("/list")) return reply([...disk.keys()]);
    const content = disk.get(url.searchParams.get("path") ?? "");
    return content === undefined ? reply({ error: "missing" }, 500) : reply({ content });
  }));
});
afterEach(() => {
  client.clear();
  vi.unstubAllGlobals();
});

const requestsFor = (path: string) => vi.mocked(fetch).mock.calls
  .filter(([url]) => String(url).includes(`path=${encodeURIComponent(path)}`)).length;

describe.each([
  ["config on a server", () => configFiles("remote-a"), "/api/config", { serverId: "remote-a" }],
  ["templates", () => templateFiles(), "/api/templates", {}],
])("file actions for %s", (_name, makeSource, base, target) => {
  it("sends a save to the instance the source was made for", async () => {
    await fileActions(client, makeSource()).save("app.yml", "new: 2");
    expect(posts).toEqual([{ path: `${base}/write`, body: { filePath: "app.yml", content: "new: 2", ...target } }]);
  });

  it("saves against a revision, and remembers the one it gets back", async () => {
    const source = makeSource();
    expect(await fileActions(client, source).save("app.yml", "new: 2", "r1")).toBe("r2");
    expect(posts[0].body.expectedRevision).toBe("r1");
    expect(client.getQueryData(source.file("app.yml").queryKey)?.revision).toBe("r2");
  });

  it("creates without permission to replace, and says why it failed", async () => {
    const actions = fileActions(client, makeSource());
    await actions.create("web.yml", "a: 1");
    expect(posts[0].body.ifAbsent).toBe(true);
    failWith = { status: 409, error: 'File "web.yml" already exists', code: "exists" };
    await expect(actions.create("web.yml", "a: 1")).rejects.toMatchObject({
      code: "exists", message: 'File "web.yml" already exists',
    });
  });

  it("finishes a save without waiting for a refetch, and shows the saved text at once", async () => {
    const source = makeSource();
    const observer = new QueryObserver(client, source.file("app.yml"));
    const unsubscribe = observer.subscribe(() => undefined);
    try {
      await expect.poll(() => observer.getCurrentResult().data?.content).toBe("old: 1");
      const started = performance.now();
      await fileActions(client, source).save("app.yml", "new: 2");
      expect(performance.now() - started).toBeLessThan(250);
      expect(observer.getCurrentResult().data?.content).toBe("new: 2");
    } finally {
      unsubscribe();
    }
  });

  it("carries content to the new name and never asks for the old one again", async () => {
    const source = makeSource();
    const observer = new QueryObserver(client, source.file("app.yml"));
    const unsubscribe = observer.subscribe(() => undefined);
    try {
      await expect.poll(() => observer.getCurrentResult().isSuccess).toBe(true);
      await fileActions(client, source).rename("app.yml", "web.yml");
      observer.setOptions(source.file("web.yml"));
      expect(observer.getCurrentResult().data?.content).toBe("old: 1");
      await new Promise((resolve) => setTimeout(resolve, 700));
      expect(requestsFor("app.yml")).toBe(1);
    } finally {
      unsubscribe();
    }
  });

  it("refreshes the file list after a delete", async () => {
    const source = makeSource();
    const observer = new QueryObserver(client, source.list());
    const unsubscribe = observer.subscribe(() => undefined);
    try {
      await expect.poll(() => observer.getCurrentResult().data).toEqual(["app.yml"]);
      await fileActions(client, source).remove("app.yml");
      await expect.poll(() => observer.getCurrentResult().data, { timeout: 2_000 }).toEqual([]);
    } finally {
      unsubscribe();
    }
  });

  it("leaves the cached file alone when a save fails", async () => {
    const source = makeSource();
    await client.fetchQuery(source.file("app.yml"));
    failWith = { status: 500, error: "disk full" };
    await expect(fileActions(client, source).save("app.yml", "new: 2")).rejects.toThrow("disk full");
    expect(client.getQueryData(source.file("app.yml").queryKey)?.content).toBe("old: 1");
  });
});
