# @payload-kit/language-pt-pt

## 0.1.0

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

## 0.1.0-alpha.2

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

## 0.1.0-alpha.1

### Patch Changes

- [#4](https://github.com/gngz/payload-kit/pull/4) [`22e8f16`](https://github.com/gngz/payload-kit/commit/22e8f16e4292448a8730e023b955cab588bb7ae3) Thanks [@gngz](https://github.com/gngz)! - Rewrite package READMEs in English with updated options, exports, and behavior notes for the initial alpha release.

## 0.1.0-alpha.0

### Minor Changes

- Initial release of `@payload-kit/language-pt-pt`:
  - Complete European Portuguese (`pt-PT`) Admin UI translations for Payload CMS.
  - Deep partial override support via plugin options.
  - Standalone `@payload-kit/language-pt-pt/translations` subpath export.
