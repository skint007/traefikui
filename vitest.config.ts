import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  // Next.js needs "jsx": "preserve" in tsconfig.json, which tests cannot run.
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    environment: "node",
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
