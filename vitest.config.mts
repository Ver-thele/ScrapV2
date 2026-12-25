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
    // 파일 47개가 동시에 처음 뜰 때 라우트 모듈을 불러오느라 첫 테스트가 기본 5초를 넘는 일이 있다(테스트 전용, 사이트 속도와 무관)
    testTimeout: 20000,
  },
});
