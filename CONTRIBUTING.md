# Contributing to payload-kit

Thank you for contributing to **payload-kit**!

## Prerequisites

- **Node.js** `>= 20` (managed via `mise.toml`)
- **pnpm** `12.x`

## Local Setup

```bash
pnpm install
pnpm build
pnpm test
```

## Commit Convention

All commits must follow [Conventional Commits](https://www.conventionalcommits.org/) and are validated by `commitlint` via Husky hooks:

```text
<type>(<scope>): <description>
```

Examples:

- `feat(oidc): add custom claim mapper`
- `fix(audit-logs): handle empty diff arrays`
- `docs(rbac): clarify field combinator precedence`

## Adding a Changeset (Automatic Changelog & Releases)

Any user-facing change (`feat`, `fix`, breaking change) must include a changeset so that `CHANGELOG.md` and npm versions are updated automatically on release:

```bash
pnpm changeset
```

Select the affected package(s), choose the semver bump (`patch`, `minor`, `major`), and write a concise summary. Commit the generated `.changeset/*.md` file with your PR.

## Verification Checklist

Before opening a pull request, ensure all checks pass:

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm check:pkg
```
