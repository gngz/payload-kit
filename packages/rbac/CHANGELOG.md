# @payload-kit/rbac

## 0.1.0

### Minor Changes

- Initial release of `@payload-kit/rbac`:
  - Role and atomic capability registry with role inheritance and wildcard matching (`*`, `resource:*`).
  - Collection access guards (`requireCapability`, `requireAnyCapability`, `requireAllCapabilities`, `requireRole`).
  - Field-level access guards and Row-Level Security combinators (`andAccess`, `orAccess`, `scopedToOwner`) resolved in memory.
