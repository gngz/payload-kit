import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  fixedExtension: false,
  dts: true,
  sourcemap: true,
  clean: true,
  deps: {
    alwaysBundle: [/^@payload-kit\/internal-utils/],
  },
});
