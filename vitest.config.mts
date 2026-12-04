import { defineConfig } from "vitest/config";
import path from "node:path";

// SPEC §3·§11: 테스트는 TZ=UTC에서 돈다. 워커가 이 값을 물려받는다.
process.env.TZ = "UTC";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "server-only": path.resolve(import.meta.dirname, "tests/stubs/empty.ts"),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    env: { TZ: "UTC" },
  },
});
