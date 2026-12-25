import { describe, expect, it } from "vitest";
import { resolveServer } from "../server-scope";

const servers = [{ id: "a", isDefault: false }, { id: "b", isDefault: true }];
const noDefault = [{ id: "a", isDefault: false }];

describe("which server the app shows", () => {
  it("keeps a choice that still exists", () => {
    expect(resolveServer("a", { servers })).toEqual({ serverId: "a" });
  });

  it("keeps local when the user chose local, even with a default server", () => {
    expect(resolveServer(null, { servers })).toEqual({ serverId: null });
  });

  it("opens the default server when nothing was ever chosen, or else local", () => {
    expect(resolveServer(undefined, { servers })).toEqual({ serverId: "b" });
    expect(resolveServer(undefined, { servers: noDefault })).toEqual({ serverId: null });
  });

  it("falls back when the chosen server was deleted", () => {
    expect(resolveServer("gone", { servers })).toEqual({ serverId: "b" });
    expect(resolveServer("gone", { servers: [] })).toEqual({ serverId: null });
  });

  it("uses a stored choice at once instead of waiting for the server list", () => {
    expect(resolveServer("a", {})).toEqual({ serverId: "a" });
    expect(resolveServer(null, {})).toEqual({ serverId: null });
  });

  it("waits for the list only when it needs the default", () => {
    expect(resolveServer(undefined, {})).toBeNull();
    expect(resolveServer(undefined, { failed: true })).toEqual({ serverId: null });
  });
});
