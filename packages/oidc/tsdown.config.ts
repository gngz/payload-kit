import { copyFileSync } from "node:fs";
import path from "node:path";

import { defineConfig } from "tsdown";

export default defineConfig([
  {
    entry: { index: "src/index.ts" },
    format: ["esm"],
    fixedExtension: false,
    dts: true,
    sourcemap: true,
    clean: true,
    deps: {
      alwaysBundle: [/^@payload-kit\/internal-utils/],
    },
  },
  {
    entry: { client: "src/client.tsx" },
    format: ["esm"],
    fixedExtension: false,
    dts: true,
    sourcemap: true,
    clean: false,
    deps: {
      alwaysBundle: [/^@payload-kit\/internal-utils/],
    },
    plugins: [
      {
        name: "externalize-css-module",
        resolveId: {
          order: "pre",
          handler(source) {
            return source.endsWith(".module.css")
              ? { id: "./styles.module.css", external: true }
              : null;
          },
        },
      },
    ],
    onSuccess() {
      copyFileSync(
        path.resolve("src/components/login-button/styles.module.css"),
        path.resolve("dist/styles.module.css"),
      );
    },
  },
  {
    entry: { rsc: "src/rsc.ts" },
    format: ["esm"],
    fixedExtension: false,
    dts: true,
    sourcemap: true,
    clean: false,
    deps: {
      neverBundle: [/\.module\.css$/, "./client.js"],
    },
    plugins: [
      {
        name: "externalize-client-boundary",
        resolveId: {
          order: "pre",
          handler(source, importer) {
            return importer?.endsWith("server.tsx") &&
              (source === "./index" || source.endsWith("/login-button/index"))
              ? { id: "./client.js", external: true }
              : null;
          },
        },
      },
    ],
  },
]);
