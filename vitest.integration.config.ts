import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    env: {
      PAYLOAD_FORCE_DRIZZLE_PUSH: "true",
    },
    globals: true,
    globalSetup: ["./internal/test-utils/src/global-setup.ts"],
    include: [
      "internal/**/__tests__/**/*.int.test.{ts,tsx}",
      "packages/**/__tests__/**/*.int.test.{ts,tsx}",
    ],
    exclude: ["**/node_modules/**", "**/dist/**"],
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
