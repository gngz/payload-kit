# @payload-kit/oidc

## 0.1.0

### Minor Changes

- [#18](https://github.com/gngz/payload-kit/pull/18) [`1bcc962`](https://github.com/gngz/payload-kit/commit/1bcc9627a04e00dc28eee88ecf29484caf2e8aa3) Thanks [@gngz](https://github.com/gngz)! - Add Post-Quantum Cryptography (PQC) support for RFC 9964 `ML-DSA-44`, `ML-DSA-65`, and `ML-DSA-87` ID token verification (requires Node.js >= 24.7.0 / OpenSSL 3.5+), expose configurable `allowedAlgorithms` with strict rejection of `none` and symmetric `HS*` algorithms, upgrade OIDC `state` signing to HKDF-SHA512 / HMAC-SHA512 with optional `stateSigningSecret`, and log verified `idTokenAlg`/`idTokenKid` metadata at debug level for cryptographic auditing.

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

- [#18](https://github.com/gngz/payload-kit/pull/18) [`1bcc962`](https://github.com/gngz/payload-kit/commit/1bcc9627a04e00dc28eee88ecf29484caf2e8aa3) Thanks [@gngz](https://github.com/gngz)! - Add Post-Quantum Cryptography (PQC) support for RFC 9964 `ML-DSA-44`, `ML-DSA-65`, and `ML-DSA-87` ID token verification (requires Node.js >= 24.7.0 / OpenSSL 3.5+), expose configurable `allowedAlgorithms` with strict rejection of `none` and symmetric `HS*` algorithms, upgrade OIDC `state` signing to HKDF-SHA512 / HMAC-SHA512 with optional `stateSigningSecret`, and log verified `idTokenAlg`/`idTokenKid` metadata at debug level for cryptographic auditing.

### Patch Changes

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

- Initial release of `@payload-kit/oidc`:
  - OpenID Connect Discovery, PKCE S256, and JWKS ID token verification.
  - Verified-email account linking, auto-provisioning, and claim-to-role mapping.
  - Optional `sso-settings` Admin global for runtime provider configuration.
  - RSC-safe (`@payload-kit/oidc/rsc`) and client (`@payload-kit/oidc/client`) Admin UI login button subpaths with pure CSS modules.
