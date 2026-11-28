# AGENTS.md

Working rules for **payload-kit** (`@payload-kit/*`): a `pnpm` monorepo of independent ESM plugins for Payload CMS v3 (`packages/*`) and its bilingual static documentation site (`apps/website`).

## Packaging & Architecture

- **Relative internal imports only**: keep every plugin self-contained with zero host-app path aliases (`@/...`). Declare `payload`, `react`, `next`, and `@payloadcms/*` in `peerDependencies` so `tsdown` leaves them external.
- **ESM + tree-shaking**: emit ESM and `.d.ts` to `dist/` via `tsdown` (`fixedExtension: false`). Keep `"sideEffects": false` on pure TS packages and `"sideEffects": ["**/*.css"]` on packages shipping CSS modules (`packages/oidc`).
- **RSC / Client boundary (`packages/oidc`)**:
  - `src/index.ts` stays server/config-only.
  - `src/client.tsx` starts with `"use client";` and externalizes `./styles.module.css` (copied to `dist/styles.module.css`).
  - `src/rsc.ts` imports `OidcLoginButton` across the external `./client.js` boundary to preserve Next.js App Router's Server → Client boundary.
  - Keep `OIDC_LOGIN_BUTTON*` constants in `src/constants.ts` pointed at `@payload-kit/oidc/rsc#OidcLoginButtonServer` and `@payload-kit/oidc/client#OidcLoginButton`.
- **TypeScript & TSDoc**: write strict types (zero `any`), use the `node:` protocol for Node built-ins, and document exported APIs with TSDoc.

## Website & Docs Synchronization (`apps/website`)

Treat `apps/website` (Next.js 16 + Fumadocs, static export to GitHub Pages) as part of the deliverable—every plugin change ships with its docs and catalog updated in the same turn:

- **API, option, export, or behavior change in `packages/*`**: update the matching EN (`.mdx`) and PT-PT (`.pt.mdx`) pages under `apps/website/content/docs/plugins/<slug>/`, `apps/website/src/app/[lang]/(home)/page.tsx` (`PLUGIN_SPECS` snippets/exports if affected), and the package's `README.md`.
- **New plugin or new category**:
  1. Register the category (if new) in `CATEGORIES` and the plugin in `PLUGIN_SPECS` inside `apps/website/src/app/[lang]/(home)/page.tsx` (powers both `StackBuilder` and `PackageCatalog`).
  2. Create a per-plugin folder `apps/website/content/docs/plugins/<slug>/` with `meta.json`, `meta.pt.json`, `index.mdx`, `index.pt.mdx`, and any topic subpages, then wire it into `apps/website/content/docs/meta.json`, `meta.pt.json`, `index.mdx`, and `index.pt.mdx`.
- **Bilingual parity (EN + PT-PT)**: write Portuguese in authentic European Portuguese (`utilizadores`, `palavra-passe`, `fornecedor`, `guardar`, `eliminar`, `iniciar sessão`).
- **Static export & MDX gotchas**:
  - Keep `i18n: true` (never the `defineI18n` object) in `apps/website/src/lib/layout.shared.tsx`, and keep `<RootProvider>` in `apps/website/src/app/layout.tsx` (with `<I18nProvider>` in `[lang]/layout.tsx`).
  - Surround fenced code blocks inside `<Tab>` with blank lines so Prettier preserves them as blocks, and use `dotenv` (not `env`) for `.env` code fences.
  - Use CSS tokens from `apps/website/src/app/tokens.css` (4px `--space-*` scale, single elevation per surface).

## Verification Gate

Every task completes only when all applicable checks exit `0` with zero warnings:

```bash
pnpm format
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm check:pkg
```

Whenever `apps/website` is modified, also pass:

```bash
pnpm --filter @payload-kit/website typecheck
pnpm docs:build
```

## Git & Releases

- Use Conventional Commits (`<type>(<scope>): <description>`, lowercase, imperative, ≤ 100 chars).
- Add a changeset (`pnpm changeset`) for any user-facing package change (`feat`, `fix`, breaking change) so Changesets updates `CHANGELOG.md` and versions automatically.
- Wait for an explicit user request before creating commits.
