import { describe, expect, it } from "vitest";
import { copyFilename, renameFilename, toYamlFilename, withoutExtension } from "../yaml-filename";

describe("YAML filenames", () => {
  it("adds an extension only when one is missing", () => {
    expect(toYamlFilename("  app ")).toBe("app.yaml");
    expect(toYamlFilename("app.yml")).toBe("app.yml");
    expect(toYamlFilename("sub/app.yaml")).toBe("sub/app.yaml");
    expect(toYamlFilename("app.v2")).toBe("app.v2.yaml");
    expect(toYamlFilename("   ")).toBe("");
  });

  it("keeps the original extension when a file is renamed", () => {
    expect(withoutExtension("sub/app.yml")).toBe("sub/app");
    expect(renameFilename("sub/app.yml", "sub/web")).toBe("sub/web.yml");
    expect(renameFilename("app.yml", "web.yaml")).toBe("web.yaml");
  });

  it("suggests a copy beside the original", () => {
    expect(copyFilename("sub/app.yml")).toBe("sub/app-copy.yml");
  });
});
