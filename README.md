# payload-kit

[![CI](https://github.com/gngz/payload-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/gngz/payload-kit/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Docs](https://img.shields.io/badge/Docs-payload--kit.pages.dev-0f172a)](https://payload-kit.pages.dev)

Modular ESM plugins for [Payload CMS](https://payloadcms.com). Read the full documentation in English and European Portuguese at [payload-kit.pages.dev](https://payload-kit.pages.dev).

## Packages

| Package                                                      | Version                                                                                                                               | Description                                                                       |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [`@payload-kit/audit-logs`](./packages/audit-logs)           | [![npm](https://img.shields.io/npm/v/@payload-kit/audit-logs/alpha)](https://www.npmjs.com/package/@payload-kit/audit-logs)           | Audit trail and activity logging with field diffs, snapshots, and pruning tasks   |
| [`@payload-kit/rbac`](./packages/rbac)                       | [![npm](https://img.shields.io/npm/v/@payload-kit/rbac/alpha)](https://www.npmjs.com/package/@payload-kit/rbac)                       | Role-based access control and capability engine with typed guards and combinators |
| [`@payload-kit/oidc`](./packages/oidc)                       | [![npm](https://img.shields.io/npm/v/@payload-kit/oidc/alpha)](https://www.npmjs.com/package/@payload-kit/oidc)                       | OpenID Connect and SSO authentication with PKCE, JWKS verification, and Admin UI  |
| [`@payload-kit/password-policy`](./packages/password-policy) | [![npm](https://img.shields.io/npm/v/@payload-kit/password-policy/alpha)](https://www.npmjs.com/package/@payload-kit/password-policy) | Configurable password rules and validation for auth collections                   |
| [`@payload-kit/language-pt-pt`](./packages/language-pt-pt)   | [![npm](https://img.shields.io/npm/v/@payload-kit/language-pt-pt/alpha)](https://www.npmjs.com/package/@payload-kit/language-pt-pt)   | European Portuguese (`pt-PT`) translations for the Payload Admin UI               |

## Compatibility

| Target      | Supported versions  |
| ----------- | ------------------- |
| Payload CMS | `^3.0.0`            |
| Next.js     | `>=15.0.0` (15, 16) |
| React       | `^19.0.0`           |
| Module      | ESM-only            |

## Quick start

Install only the plugins you need:

```bash
pnpm add @payload-kit/rbac @payload-kit/audit-logs @payload-kit/password-policy
```

Register them in `payload.config.ts`:

```ts
import { buildConfig } from "payload";
import { auditPlugin } from "@payload-kit/audit-logs";
import { passwordPolicyPlugin } from "@payload-kit/password-policy";
import { rbacPlugin } from "@payload-kit/rbac";

export default buildConfig({
  plugins: [
    rbacPlugin({
      roles: {
        admin: { capabilities: ["*"] },
        editor: { capabilities: ["posts:read", "posts:write"] },
      },
    }),
    auditPlugin(),
    passwordPolicyPlugin({
      minLength: 12,
      requireUppercase: true,
      requireNumber: true,
    }),
  ],
});
```

## AI coding agents

Install the `payload-kit` Agent Skill for Claude Code, Cursor, Codex, Antigravity, Copilot, or Windsurf:

```bash
npx skills add gngz/payload-kit
```

The documentation site also serves machine-readable English docs at [payload-kit.pages.dev/llms.txt](https://payload-kit.pages.dev/llms.txt) and [payload-kit.pages.dev/llms-full.txt](https://payload-kit.pages.dev/llms-full.txt).

## Development

Requires Node.js `>= 22.22.2` and pnpm `12.x` (see [mise.toml](./mise.toml)):

```bash
pnpm install
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm check:pkg
```

To run or build the bilingual documentation site under `apps/website`:

```bash
pnpm docs:dev
pnpm docs:build
```

## Releases and contributing

This monorepo uses [Changesets](https://github.com/changesets/changesets) for independent versioning, changelog generation, and npm publishing with provenance:

```bash
pnpm changeset
```

See [CONTRIBUTING.md](./CONTRIBUTING.md), [SECURITY.md](./SECURITY.md), and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).

## License

[MIT](./LICENSE) © [gngz](https://github.com/gngz)
