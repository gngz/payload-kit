# @payload-kit/rbac

## 0.1.0-alpha.0

### Minor Changes

- Initial release of `@payload-kit/rbac`:
  - Role and atomic capability registry with role inheritance and wildcard matching (`*`, `resource:*`).
  - Collection access guards (`requireCapability`, `requireRole`, `requireAuth`, `nobody`, `anyone`) and Row-Level Security combinators (`and`, `or`, `not`) resolved in memory.
  - Field-level access guards (`requireFieldCapability`, `requireFieldRole`, `requireFieldAuth`, `readOnlyField`, `systemOnlyField`) and boolean combinators (`fieldAnd`, `fieldOr`, `fieldNot`).
