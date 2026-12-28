# `@payload-kit/example`

Reference Payload CMS 3 + Next.js 16 application demonstrating all five `@payload-kit/*` plugins wired together:

- `@payload-kit/rbac` (`admin`, `editor`, `viewer` roles + field-level guards)
- `@payload-kit/password-policy` (European Portuguese password policy + `createPasswordField`)
- `@payload-kit/audit-logs` (collection & global audit trail with diff tracking)
- `@payload-kit/oidc` (optional OIDC/SSO login + `sso-settings` global)
- `@payload-kit/language-pt-pt` (European Portuguese Admin UI translations)

## Quick Start

From the repository root:

```bash
# 1. Start PostgreSQL
docker compose -f apps/example/docker-compose.yml up -d

# 2. Configure environment variables
cp apps/example/.env.example apps/example/.env

# 3. Build workspace plugins
pnpm build

# 4. (Optional) Seed sample users and posts
pnpm --filter @payload-kit/example seed

# 5. Start the dev server
pnpm example:dev
```

Open [http://localhost:3000/admin](http://localhost:3000/admin).
