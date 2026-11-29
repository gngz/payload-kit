# AGENTS.md

Working rules for **payload-kit** (`@payload-kit/*`): a `pnpm` monorepo of independent ESM plugins for Payload CMS (`packages/*`) and its bilingual static documentation site (`apps/website`).

## Packaging & Architecture

- **Relative internal imports only**: keep every plugin self-contained with relative paths and zero host-app path aliases (`@/...`). Declare `payload`, `react`, `next`, and `@payloadcms/*` in `peerDependencies` so `tsdown` leaves them external.
- **ESM + tree-shaking**: emit ESM and `.d.ts` to `dist/` via `tsdown` (`fixedExtension: false`). Keep `"sideEffects": false` on pure TS packages and `"sideEffects": ["**/*.css"]` on packages shipping CSS modules (`packages/oidc`).
- **RSC / Client boundary (`packages/oidc`)**:
  - Keep `src/index.ts` server and config-only.
  - Start `src/client.tsx` with `"use client";` and externalize `./styles.module.css` (copied to `dist/styles.module.css`).
  - Import `OidcLoginButton` in `src/rsc.ts` across the external `./client.js` boundary to preserve the Next.js App Router Server-to-Client boundary.
  - Keep `OIDC_LOGIN_BUTTON*` constants in `src/constants.ts` pointed at `@payload-kit/oidc/rsc#OidcLoginButtonServer` and `@payload-kit/oidc/client#OidcLoginButton`.
- **TypeScript & TSDoc**: write strict types (zero `any`), use the `node:` protocol for Node built-ins, and document exported APIs with TSDoc.

## Website & Docs Synchronization (`apps/website`)

Treat `apps/website` (Next.js 16 + Fumadocs, static export deployed to Cloudflare Pages) as part of the deliverable. Ship plugin changes with matching docs and catalog updates in the same turn:

- **API, option, export, or behavior change in `packages/*`**: update the matching EN (`.mdx`) and PT-PT (`.pt.mdx`) pages under `apps/website/content/docs/plugins/<slug>/`, `apps/website/src/app/[lang]/(home)/page.tsx` (`PLUGIN_SPECS` snippets and exports if affected), the package's `README.md`, and `skills/payload-kit/references/<slug>.md` (plus `skills/payload-kit/SKILL.md` if a gotcha or plugin list entry changes).
- **New plugin or new category**:
  1. Register the category (if new) in `CATEGORIES` and the plugin in `PLUGIN_SPECS` inside `apps/website/src/app/[lang]/(home)/page.tsx` (powers both `StackBuilder` and `PackageCatalog`).
  2. Create a per-plugin folder `apps/website/content/docs/plugins/<slug>/` with `meta.json`, `meta.pt.json`, `index.mdx`, `index.pt.mdx`, and any topic subpages, then wire it into `apps/website/content/docs/meta.json`, `meta.pt.json`, `index.mdx`, and `index.pt.mdx`.
  3. Add `skills/payload-kit/references/<slug>.md` and add the plugin row and gotchas to `skills/payload-kit/SKILL.md`.
- **LLM documentation endpoints**: `pnpm docs:build` statically emits `/llms.txt` and `/llms-full.txt` from the English docs via `apps/website/src/lib/llms.ts` (live at `https://payload-kit.pages.dev/llms.txt` and `https://payload-kit.pages.dev/llms-full.txt`).
- **Bilingual parity (EN + PT-PT)**: write Portuguese in authentic European Portuguese (`utilizadores`, `palavra-passe`, `fornecedor`, `guardar`, `eliminar`, `iniciar sessão`).
- **Static export & MDX gotchas**:
  - Keep `i18n: true` in `apps/website/src/lib/layout.shared.tsx` (passing the `defineI18n` object breaks static export), and keep `<RootProvider>` in `apps/website/src/app/layout.tsx` with `<I18nProvider>` in `[lang]/layout.tsx`.
  - Surround fenced code blocks inside `<Tab>` with blank lines so Prettier preserves them as blocks, and use `dotenv` as the fence language for `.env` blocks.
  - Use CSS tokens from `apps/website/src/app/tokens.css` (4px `--space-*` scale, single elevation per surface).

## Verification Gate

A task is complete only when every applicable check exits `0` with zero warnings:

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
- **Releasing**: read [RELEASING.md](RELEASING.md) before cutting a release, entering or exiting prerelease mode, or onboarding a new package to npm Trusted Publishing.
- Wait for an explicit user request before creating commits.
