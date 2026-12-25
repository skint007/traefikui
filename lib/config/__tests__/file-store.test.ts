import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFileStore } from "../file-store";

let parent: string;
let root: string;
let onChange: ReturnType<typeof vi.fn<() => void>>;

beforeEach(async () => {
  parent = await fs.mkdtemp(path.join(os.tmpdir(), "traefikui-store-"));
  root = path.join(parent, "config");
  await fs.mkdir(root);
  onChange = vi.fn<() => void>();
});
afterEach(() => fs.rm(parent, { recursive: true, force: true }));

const store = () => createFileStore({ root, recursive: true, requireValidYaml: true, onChange });
const disk = (name: string) => fs.readFile(path.join(root, name), "utf8");
const put = (name: string, content: string) => fs.writeFile(path.join(root, name), content);

describe("file store", () => {
  it("creates, reads, moves, copies, lists and removes files", async () => {
    const files = store();
    await files.create("app.yaml", "a: 1\n");
    await files.move("app.yaml", "nested/web.yml");
    await files.copy("nested/web.yml", "copy.yaml");
    expect(await files.list()).toEqual(["copy.yaml", "nested/web.yml"]);
    expect((await files.read("copy.yaml")).content).toBe("a: 1\n");
    await files.remove("copy.yaml");
    expect(await files.list()).toEqual(["nested/web.yml"]);
    expect(onChange).toHaveBeenCalledTimes(4);
  });

  it("never replaces an existing file when creating, moving or copying", async () => {
    await put("live.yaml", "live: 1\n");
    await put("other.yaml", "other: 1\n");
    const files = store();
    const exists = { code: "exists", message: 'File "live.yaml" already exists' };
    await expect(files.create("live.yaml", "stub: 1\n")).rejects.toMatchObject(exists);
    await expect(files.move("other.yaml", "live.yaml")).rejects.toMatchObject(exists);
    await expect(files.copy("other.yaml", "live.yaml")).rejects.toMatchObject(exists);
    expect(await disk("live.yaml")).toBe("live: 1\n");
    expect(await disk("other.yaml")).toBe("other: 1\n");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("refuses a save based on an older version, and allows it without one", async () => {
    await put("app.yaml", "a: 1\n");
    const files = store();
    const { revision } = await files.read("app.yaml");
    await put("app.yaml", "a: outside\n");
    await expect(files.save("app.yaml", "a: mine\n", { expectedRevision: revision }))
      .rejects.toMatchObject({ code: "conflict" });
    expect(await disk("app.yaml")).toBe("a: outside\n");
    await files.save("app.yaml", "a: mine\n");
    expect(await disk("app.yaml")).toBe("a: mine\n");
  });

  it("treats a file deleted during editing as a conflict", async () => {
    await put("app.yaml", "a: 1\n");
    const files = store();
    const { revision } = await files.read("app.yaml");
    await fs.unlink(path.join(root, "app.yaml"));
    await expect(files.save("app.yaml", "a: 2\n", { expectedRevision: revision }))
      .rejects.toMatchObject({ code: "conflict" });
  });

  it("returns the revision the next save needs, and lets one of two racing saves win", async () => {
    const files = store();
    const { revision } = await files.create("app.yaml", "a: 1\n");
    expect((await files.read("app.yaml")).revision).toBe(revision);
    const racing = await Promise.allSettled([
      files.save("app.yaml", "a: first\n", { expectedRevision: revision }),
      files.save("app.yaml", "a: second\n", { expectedRevision: revision }),
    ]);
    expect(racing.map((result) => result.status)).toEqual(["fulfilled", "rejected"]);
    expect(await disk("app.yaml")).toBe("a: first\n");
  });

  it("keeps permissions, leaves no temporary files, and never exposes a half-written file", async () => {
    await put("app.yaml", "a: 1\n");
    await fs.chmod(path.join(root, "app.yaml"), 0o640);
    const reader = await fs.open(path.join(root, "app.yaml"));
    try {
      await store().save("app.yaml", "a: 2\n");
      // A process that already had the file open still sees complete old content.
      expect(await reader.readFile("utf8")).toBe("a: 1\n");
    } finally {
      await reader.close();
    }
    expect(await disk("app.yaml")).toBe("a: 2\n");
    expect((await fs.stat(path.join(root, "app.yaml"))).mode & 0o777).toBe(0o640);
    expect(await fs.readdir(root)).toEqual(["app.yaml"]);
  });

  it("writes through a symlink instead of replacing it", async () => {
    await fs.writeFile(path.join(parent, "real.yaml"), "a: 1\n");
    await fs.symlink(path.join(parent, "real.yaml"), path.join(root, "link.yaml"));
    await store().save("link.yaml", "a: 2\n");
    expect((await fs.lstat(path.join(root, "link.yaml"))).isSymbolicLink()).toBe(true);
    expect(await fs.readFile(path.join(parent, "real.yaml"), "utf8")).toBe("a: 2\n");
  });

  it("still saves when the directory cannot take a temporary file", async () => {
    await put("app.yaml", "a: 1\n");
    await fs.chmod(root, 0o555);
    try {
      await store().save("app.yaml", "a: 2\n");
      expect(await disk("app.yaml")).toBe("a: 2\n");
    } finally {
      await fs.chmod(root, 0o755);
    }
  });

  it("reports invalid YAML with its position, without touching the file", async () => {
    await put("app.yaml", "a: 1\n");
    await expect(store().save("app.yaml", "a: [1\n")).rejects.toMatchObject({
      code: "invalid-yaml",
      message: expect.stringMatching(/^Invalid YAML: .*line \d+/),
    });
    expect(await disk("app.yaml")).toBe("a: 1\n");
  });

  it("opens and copies a broken file so it can be repaired", async () => {
    await put("broken.yaml", "a: [1\n");
    const files = store();
    expect((await files.read("broken.yaml")).content).toBe("a: [1\n");
    await files.copy("broken.yaml", "broken-copy.yaml");
    expect(await disk("broken-copy.yaml")).toBe("a: [1\n");
  });

  it("reports a missing file by name", async () => {
    const missing = { code: "not-found", message: 'File "gone.yaml" was not found' };
    const files = store();
    await expect(files.read("gone.yaml")).rejects.toMatchObject(missing);
    await expect(files.remove("gone.yaml")).rejects.toMatchObject(missing);
    await expect(files.move("gone.yaml", "x.yaml")).rejects.toMatchObject(missing);
    await expect(files.copy("gone.yaml", "x.yaml")).rejects.toMatchObject(missing);
  });

  it.each([
    ["a parent path", "../config-evil/secret.yaml"],
    ["an absolute path", "/etc/secret.yaml"],
    ["the root itself", "."],
    ["a file that is not YAML", "acme.json"],
    ["a value that is not text", 5 as unknown as string],
  ])("rejects %s for every operation", async (_name, bad) => {
    // A sibling whose name starts with the root's name once passed the check.
    await fs.mkdir(path.join(parent, "config-evil"));
    await fs.writeFile(path.join(parent, "config-evil", "secret.yaml"), "secret: 1\n");
    await put("ok.yaml", "ok: 1\n");
    const files = store();
    const invalid = { code: "invalid-path" };
    await expect(files.read(bad)).rejects.toMatchObject(invalid);
    await expect(files.create(bad, "a: 1")).rejects.toMatchObject(invalid);
    await expect(files.save(bad, "a: 1")).rejects.toMatchObject(invalid);
    await expect(files.remove(bad)).rejects.toMatchObject(invalid);
    await expect(files.move("ok.yaml", bad)).rejects.toMatchObject(invalid);
    await expect(files.copy(bad, "x.yaml")).rejects.toMatchObject(invalid);
  });

  it("lists nothing for a missing root, but reports one it cannot read", async () => {
    expect(await createFileStore({ root: path.join(parent, "none"), recursive: true }).list()).toEqual([]);
    await fs.chmod(root, 0o000);
    try {
      await expect(store().list()).rejects.toThrow();
    } finally {
      await fs.chmod(root, 0o755);
    }
  });

  it("can stay at the top level and accept text that is not valid YAML", async () => {
    await fs.mkdir(path.join(root, "sub"));
    await put("sub/deep.yaml", "a: 1\n");
    const templates = createFileStore({ root, recursive: false });
    await templates.create("web.yaml", "{{name}}: [\n");
    expect(await templates.list()).toEqual(["web.yaml"]);
  });
});
