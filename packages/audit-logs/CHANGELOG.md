# @payload-kit/audit-logs

## 0.1.0-alpha.1

### Patch Changes

- [#4](https://github.com/gngz/payload-kit/pull/4) [`22e8f16`](https://github.com/gngz/payload-kit/commit/22e8f16e4292448a8730e023b955cab588bb7ae3) Thanks [@gngz](https://github.com/gngz)! - Rewrite package READMEs in English with updated options, exports, and behavior notes for the initial alpha release.

## 0.1.0-alpha.0

### Minor Changes

- Initial release of `@payload-kit/audit-logs`:
  - Read-only `audit-logs` collection recording `create`, `update`, `delete`, `login`, and `logout` events across monitored collections and globals.
  - Before/after field diffs, document snapshots, and automatic secret redaction.
  - Client IP and User-Agent metadata capture.
  - Configurable retention policy with scheduled pruning task and admin endpoint.
