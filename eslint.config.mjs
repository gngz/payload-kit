import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import prettier from "eslint-config-prettier";
import unicorn from "eslint-plugin-unicorn";
import tseslint from "typescript-eslint";

export default defineConfig(
  {
    ignores: [
      "**/dist/**",
      "**/node_modules/**",
      "**/coverage/**",
      "**/.changeset/**",
      "**/.next/**",
      "**/out/**",
      "**/.source/**",
      "**/next-env.d.ts",
      "apps/example/src/app/(payload)/admin/importMap.js",
      "apps/example/src/payload-types.ts",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  unicorn.configs.recommended,
  prettier,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "unicorn/no-null": "off",
      "unicorn/name-replacements": "off",
      "unicorn/filename-case": [
        "error",
        {
          case: "kebabCase",
          ignore: [String.raw`^\[.*\]\.tsx?$`, "^__tests__$"],
        },
      ],
    },
  },
  {
    files: ["apps/website/src/app/**/route.ts", "apps/website/src/app/**/page.tsx"],
    rules: {
      "unicorn/consistent-boolean-name": "off",
    },
  },
);
