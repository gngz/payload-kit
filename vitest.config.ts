import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "node",
    globals: true,
    include: [
      "internal/**/__tests__/**/*.test.{ts,tsx}",
      "packages/**/__tests__/**/*.test.{ts,tsx}",
    ],
    exclude: ["**/node_modules/**", "**/dist/**", "**/*.int.test.{ts,tsx}"],
    typecheck: {
      enabled: true,
      tsconfig: "./tsconfig.json",
      include: ["packages/**/__tests__/**/*.test-d.{ts,tsx}"],
    },
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["internal/*/src/**/*.{ts,tsx}", "packages/*/src/**/*.{ts,tsx}"],
      exclude: ["**/__tests__/**", "**/*.d.ts", "internal/test-utils/**"],
      thresholds: {
        statements: 85,
        branches: 75,
        functions: 85,
        lines: 85,
      },
    },
  },
});
