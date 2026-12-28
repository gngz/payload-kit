---
"@payload-kit/rbac": minor
"@payload-kit/password-policy": minor
"@payload-kit/audit-logs": patch
"@payload-kit/oidc": patch
---

Security hardening and field factory improvements across plugins:

- **`@payload-kit/rbac`**:
  - Add `createRoleField()` and `rbac.roleField()` for explicit, write-protected `select` role field placement (`access.create`/`access.update` default to `superAdminRole` or `nobodyField`).
  - Remove `syncUserRolesField` and `roleFieldOverrides` in favor of explicit `createRoleField()` / `rbac.roleField()`.
  - Enforce `userCollectionSlug` fail-closed at runtime across role, capability, and auth guards (`requireAuth(options?)` / `requireFieldAuth(options?)` with `AuthCheckOptions`) and isolate `createRbac()` instances from global `rbacPlugin()` options.
- **`@payload-kit/password-policy`**:
  - Add `createPasswordField()` and attach field-level password validation so `resetPassword` and Admin UI share the same policy as `beforeValidate`.
  - Enforce `maxLength` first using Unicode code-point counting to prevent DoS on oversized inputs.
- **`@payload-kit/audit-logs`**:
  - Unify actor resolution across all hooks (`afterChange`, `afterChangeGlobal`, `afterDelete`, `afterLogin`, `afterLogout`) to prevent cross-collection relationship attribution and preserve numeric ID `0`.
  - Add depth/node/circular/prototype guards to sanitization and record `[REDACTED]` diff markers when only sensitive fields change.
- **`@payload-kit/oidc`**:
  - Require `exp` claim during ID token verification and enforce strict `email_verified === true` / `auth.verify` blocking before user mutations.
