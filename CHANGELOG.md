# Changelog

All notable changes to **payload-kit** are documented here. Individual package changelogs are also maintained inside each package under `packages/*/CHANGELOG.md` via [Changesets](https://github.com/changesets/changesets).

## 0.1.0-alpha.0

Initial alpha release of **payload-kit**: modular, type-safe ESM plugins for Payload CMS.

### Security & Access

- **`@payload-kit/oidc`**: OpenID Connect SSO with Discovery, PKCE S256, JWKS token verification, verified-email account linking, claim-to-role mapping, optional `sso-settings` admin global, and RSC-safe/client Admin UI login button subpaths (`/rsc`, `/client`).
- **`@payload-kit/rbac`**: Role and atomic capability registry with inheritance, wildcard matching, and in-memory collection, field, and Row-Level Security access guard combinators.
- **`@payload-kit/audit-logs`**: Read-only `audit-logs` collection tracking `create`, `update`, `delete`, `login`, and `logout` events with field diffs, secret redaction, client IP/User-Agent metadata, and scheduled retention pruning.
- **`@payload-kit/password-policy`**: Offline password validation for Payload auth collections checking common passwords, keyboard runs, repeated blocks, and personal info, with localized EN/PT error messages.

### Localization

- **`@payload-kit/language-pt-pt`**: European Portuguese (`pt-PT`) Admin UI translations replacing Brazilian Portuguese defaults, with partial override support and a standalone `/translations` export.

### Documentation & Tooling

- Bilingual static documentation website (`en` and `pt-PT`) built with Next.js 16 and Fumadocs 16, including an interactive StackBuilder workbench and categorized package catalog.
- Monorepo setup with pnpm workspaces, `tsdown` ESM builds, `publint` + `@arethetypeswrong/cli` validation, Vitest (227 tests), ESLint 10, Prettier 3, Changesets, and GitHub Actions workflows.
