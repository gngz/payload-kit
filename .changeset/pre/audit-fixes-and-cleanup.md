---
"@payload-kit/audit-logs": patch
"@payload-kit/language-pt-pt": patch
"@payload-kit/oidc": patch
"@payload-kit/rbac": patch
---

Maintenance, dependency cleanup, and type refinements across plugins:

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
