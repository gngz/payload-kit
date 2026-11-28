# Contributing to payload-kit

Thank you for contributing to payload-kit.

## Prerequisites

- Node.js `>= 22.22.2` (managed via `mise.toml`)
- pnpm `12.x`

## Local setup

```bash
pnpm install
pnpm build
pnpm test
```

## Commit convention

Commits follow [Conventional Commits](https://www.conventionalcommits.org/) and are checked by `commitlint` via Husky hooks:

```text
<type>(<scope>): <description>
```

Examples:

- `feat(oidc): add custom claim mapper`
- `fix(audit-logs): handle empty diff arrays`
- `docs(rbac): clarify field combinator precedence`

## Changesets

Include a changeset for any user-facing package change (`feat`, `fix`, or breaking change) so Changesets can update `CHANGELOG.md` and publish versions automatically:

```bash
pnpm changeset
```

Select the affected packages, choose the semver bump (`patch`, `minor`, or `major`), write a short summary, and commit the generated `.changeset/*.md` file with your PR.

## Verification checklist

Run these checks before opening a pull request:

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm check:pkg
```

If you changed anything under `apps/website`, also run:

```bash
pnpm --filter @payload-kit/website typecheck
pnpm docs:build
```
