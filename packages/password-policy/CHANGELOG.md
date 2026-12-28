# @payload-kit/password-policy

## 0.1.0

### Minor Changes

- [#12](https://github.com/gngz/payload-kit/pull/12) [`1e2a608`](https://github.com/gngz/payload-kit/commit/1e2a6080b1273d2e7fa1a9fdd853089fcd659436) Thanks [@gngz](https://github.com/gngz)! - Security hardening and field factory improvements across plugins:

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

### Patch Changes

- [#4](https://github.com/gngz/payload-kit/pull/4) [`22e8f16`](https://github.com/gngz/payload-kit/commit/22e8f16e4292448a8730e023b955cab588bb7ae3) Thanks [@gngz](https://github.com/gngz)! - Rewrite package READMEs in English with updated options, exports, and behavior notes for the initial alpha release.

## 0.1.0-alpha.2

### Minor Changes

- [#12](https://github.com/gngz/payload-kit/pull/12) [`1e2a608`](https://github.com/gngz/payload-kit/commit/1e2a6080b1273d2e7fa1a9fdd853089fcd659436) Thanks [@gngz](https://github.com/gngz)! - Security hardening and field factory improvements across plugins:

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

## 0.1.0-alpha.1

### Patch Changes

- [#4](https://github.com/gngz/payload-kit/pull/4) [`22e8f16`](https://github.com/gngz/payload-kit/commit/22e8f16e4292448a8730e023b955cab588bb7ae3) Thanks [@gngz](https://github.com/gngz)! - Rewrite package READMEs in English with updated options, exports, and behavior notes for the initial alpha release.

## 0.1.0-alpha.0

### Minor Changes

- Initial release of `@payload-kit/password-policy`:
  - Offline password policy validation for Payload CMS auth collections.
  - Rejects common passwords, keyboard runs, repeated character blocks, and user personal information.
  - Built-in English and European Portuguese (`pt-PT`) validation messages with custom rule overrides.
