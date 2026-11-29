# @payload-kit/rbac

## 0.1.0-alpha.1

### Patch Changes

- [#4](https://github.com/gngz/payload-kit/pull/4) [`22e8f16`](https://github.com/gngz/payload-kit/commit/22e8f16e4292448a8730e023b955cab588bb7ae3) Thanks [@gngz](https://github.com/gngz)! - Rewrite package READMEs in English with updated options, exports, and behavior notes for the initial alpha release.

## 0.1.0-alpha.0

### Minor Changes

- Initial release of `@payload-kit/rbac`:
  - Role and atomic capability registry with role inheritance and wildcard matching (`*`, `resource:*`).
  - Collection access guards (`requireCapability`, `requireRole`, `requireAuth`, `nobody`, `anyone`) and Row-Level Security combinators (`and`, `or`, `not`) resolved in memory.
  - Field-level access guards (`requireFieldCapability`, `requireFieldRole`, `requireFieldAuth`, `readOnlyField`, `systemOnlyField`) and boolean combinators (`fieldAnd`, `fieldOr`, `fieldNot`).
