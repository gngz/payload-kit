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
  },
  {
    entry: { client: "src/client.tsx" },
    format: ["esm"],
    fixedExtension: false,
    dts: true,
    sourcemap: true,
    clean: false,
    plugins: [
      {
        name: "externalize-css-module",
        resolveId: {
          order: "pre",
          handler(source) {
            if (source.endsWith(".module.css")) {
              return { id: "./styles.module.css", external: true };
            }
            return null;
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
            if (
              importer?.endsWith("server.tsx") &&
              (source === "./index" || source.endsWith("/login-button/index"))
            ) {
              return { id: "./client.js", external: true };
            }
            return null;
          },
        },
      },
    ],
  },
]);
