# @payload-kit/audit-logs

## 0.1.0-alpha.0

### Minor Changes

- Initial release of `@payload-kit/audit-logs`:
  - Read-only `audit-logs` collection recording `create`, `update`, `delete`, `login`, and `logout` events across monitored collections and globals.
  - Before/after field diffs, document snapshots, and automatic secret redaction.
  - Client IP and User-Agent metadata capture.
  - Configurable retention policy with scheduled pruning task and admin endpoint.
