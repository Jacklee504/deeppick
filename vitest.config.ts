import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    testTimeout: 30000,
    pool: "forks",
    poolOptions: { forks: { singleFork: true } },
    env: { LOCAL_DB_NAME: "deeppick_test" }, // tests run in their own database
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
  },
});
