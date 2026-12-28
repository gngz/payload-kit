# @payload-kit/rbac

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

- [#34](https://github.com/gngz/payload-kit/pull/34) [`fd266c4`](https://github.com/gngz/payload-kit/commit/fd266c4f06b11c68c8e575ffebc50be9d4b6368b) Thanks [@gngz](https://github.com/gngz)! - Maintenance, dependency cleanup, and type refinements across plugins:

  - **`@payload-kit/audit-logs`**:
    - Drop the `zod` runtime dependency and validate prune endpoint bounds (`days`, `maxRecords`) with native integer checks.
    - Ignore object key insertion order differences in `calculateDiff`.
  - **`@payload-kit/language-pt-pt`**:
    - Remove deprecated `payloadPluginPtPt`, `ptPtPlugin`, and `PtPtPluginOptions` aliases.
    - Refine `DeepPartial` type handling.
  - **`@payload-kit/oidc`**:
    - Simplify `ui` client property forwarding in `oidcPlugin` and clean up `tsdown` build configuration.
  - **`@payload-kit/rbac`**:
    - Resolve super-admin status and user capabilities once per `hasAnyCapability` and `hasAllCapabilities` call.

## 0.1.0-alpha.3

### Patch Changes

- Maintenance, dependency cleanup, and type refinements across plugins:

  - **`@payload-kit/audit-logs`**:
    - Drop the `zod` runtime dependency and validate prune endpoint bounds (`days`, `maxRecords`) with native integer checks.
    - Ignore object key insertion order differences in `calculateDiff`.
  - **`@payload-kit/language-pt-pt`**:
    - Remove deprecated `payloadPluginPtPt`, `ptPtPlugin`, and `PtPtPluginOptions` aliases.
    - Refine `DeepPartial` type handling.
  - **`@payload-kit/oidc`**:
    - Simplify `ui` client property forwarding in `oidcPlugin` and clean up `tsdown` build configuration.
  - **`@payload-kit/rbac`**:
    - Resolve super-admin status and user capabilities once per `hasAnyCapability` and `hasAllCapabilities` call.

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

- Initial release of `@payload-kit/rbac`:
  - Role and atomic capability registry with role inheritance and wildcard matching (`*`, `resource:*`).
  - Collection access guards (`requireCapability`, `requireRole`, `requireAuth`, `nobody`, `anyone`) and Row-Level Security combinators (`and`, `or`, `not`) resolved in memory.
  - Field-level access guards (`requireFieldCapability`, `requireFieldRole`, `requireFieldAuth`, `readOnlyField`, `systemOnlyField`) and boolean combinators (`fieldAnd`, `fieldOr`, `fieldNot`).
