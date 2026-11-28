# payload-kit

[![CI](https://github.com/gngz/payload-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/gngz/payload-kit/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

A production-ready kit of modular plugins for [Payload CMS v3](https://payloadcms.com).

## Packages

| Package                                                      | Version                                                                                                                         | Description                                                                                     |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| [`@payload-kit/audit-logs`](./packages/audit-logs)           | [![npm](https://img.shields.io/npm/v/@payload-kit/audit-logs)](https://www.npmjs.com/package/@payload-kit/audit-logs)           | Comprehensive audit trail and activity logging with diffs, snapshots, and scheduled pruning     |
| [`@payload-kit/rbac`](./packages/rbac)                       | [![npm](https://img.shields.io/npm/v/@payload-kit/rbac)](https://www.npmjs.com/package/@payload-kit/rbac)                       | Role-Based Access Control (RBAC) and capability engine with typed guards & combinators          |
| [`@payload-kit/oidc`](./packages/oidc)                       | [![npm](https://img.shields.io/npm/v/@payload-kit/oidc)](https://www.npmjs.com/package/@payload-kit/oidc)                       | Universal OpenID Connect (OIDC) & SSO authentication with PKCE, JWKS verification, and Admin UI |
| [`@payload-kit/password-policy`](./packages/password-policy) | [![npm](https://img.shields.io/npm/v/@payload-kit/password-policy)](https://www.npmjs.com/package/@payload-kit/password-policy) | Configurable password strength and policy enforcement for auth collections                      |
| [`@payload-kit/language-pt-eu`](./packages/language-pt-eu)   | [![npm](https://img.shields.io/npm/v/@payload-kit/language-pt-eu)](https://www.npmjs.com/package/@payload-kit/language-pt-eu)   | European Portuguese (`pt-PT` / `pt-EU`) Admin UI language pack                                  |

## Installation

Install only the plugins you need:

```bash
pnpm add @payload-kit/audit-logs @payload-kit/rbac @payload-kit/oidc @payload-kit/password-policy @payload-kit/language-pt-eu
```

## Development

```bash
pnpm install
pnpm build
pnpm check:pkg
pnpm test
pnpm typecheck
pnpm lint
pnpm format:check
```

## Releases & Changelog

This repository uses [Changesets](https://github.com/changesets/changesets) with `@changesets/changelog-github` for independent semantic versioning, automated `CHANGELOG.md` generation, and npm publishing:

```bash
pnpm changeset
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for details.

## License

[MIT](./LICENSE) © [gngz](https://github.com/gngz)
