import { describe, expect, it } from "vitest";
import { findResourceFile } from "../resource-files";

describe("finding the file that defines a resource", () => {
  it("keeps a router and a service with the same name apart", () => {
    const files = { "router:app@file": "a.yaml", "service:app@file": "b.yaml" };
    expect(findResourceFile(files, "router", "app@file")).toBe("a.yaml");
    expect(findResourceFile(files, "service", "app@file")).toBe("b.yaml");
    expect(findResourceFile(files, "middleware", "app@file")).toBeUndefined();
  });

  it("understands the map an older agent sends", () => {
    expect(findResourceFile({ "app@file": "a.yaml" }, "router", "app@file")).toBe("a.yaml");
  });

  it("has no answer before the map loads or for a nameless resource", () => {
    expect(findResourceFile(undefined, "router", "app@file")).toBeUndefined();
    expect(findResourceFile({}, "router", undefined)).toBeUndefined();
  });
});
