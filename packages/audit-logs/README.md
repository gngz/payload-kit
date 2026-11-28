# @payload-kit/audit-logs

A high-integrity audit trail and activity logging plugin for **Payload CMS v3**.

Automatically creates an immutable `audit-logs` collection and records lifecycle events across monitored collections with deep diff calculation, actor tracking, and automatic sanitization of sensitive fields.

---

## Features

- **Automated Audit Logging**: Transparently tracks `create`, `update`, `delete`, `login`, and `logout` events.
- **Granular Change Diffs**: Computes `before` and `after` deltas on document updates, skipping unchanged values.
- **Strict Privacy & Sanitization**: Strips passwords, hashes, salts, reset tokens, and TOTP secrets from diffs and snapshots.
- **Tamper-Resistant Ledger**: Audit records are strictly read-only and immutable (`create: false`, `update: false`, `delete: false` by default).
- **Transaction-Safe**: Seamlessly propagates `req` across hook operations to maintain database transaction atomicity.
- **Loop Prevention**: Uses `req.context.skipAudit` to prevent recursive hook cascades.
- **Bilingual Support**: Admin UI labels and descriptions configured for both English (`en`) and European Portuguese (`pt`).

---

## Installation

Within the ThreeStudio repository or as a standalone package:

```bash
pnpm add @payload-kit/audit-logs
```

---

## Usage

In your `payload.config.ts`:

```typescript
import { buildConfig } from "payload";
import { auditPlugin } from "./plugins/payload-plugin-audit-logs/src";

export default buildConfig({
  // ...
  plugins: [
    auditPlugin({
      enabled: true,
      collections: {
        "print-orders": { trackDiff: true, trackSnapshot: true },
        "filament-stock": { trackDiff: true },
        "print-files": { trackDiff: false },
        users: {
          trackDiff: true,
          excludeFields: ["password", "totpSecret"],
        },
      },
      trackAuth: true,
      captureMetadata: true,
    }),
  ],
});
```

---

## Configuration Options

| Option                | Type                                                            | Default                    | Description                                   |
| :-------------------- | :-------------------------------------------------------------- | :------------------------- | :-------------------------------------------- |
| `enabled`             | `boolean`                                                       | `true`                     | Toggle plugin execution.                      |
| `collectionSlug`      | `string`                                                        | `"audit-logs"`             | Slug for the generated audit collection.      |
| `adminGroup`          | `false \| string \| object`                                     | `undefined`                | Custom sidebar category for the admin panel.  |
| `usersCollectionSlug` | `string`                                                        | `"users"`                  | Slug of the users collection.                 |
| `collections`         | `string[] \| Record<string, AuditCollectionOptions \| boolean>` | _(all)_                    | Collections to monitor.                       |
| `globals`             | `string[] \| Record<string, AuditCollectionOptions \| boolean>` | _(all)_                    | Globals to monitor (e.g. site-settings).      |
| `trackAuth`           | `boolean`                                                       | `true`                     | Whether to log successful logins and logouts. |
| `captureMetadata`     | `boolean`                                                       | `true`                     | Captures client IP and User-Agent headers.    |
| `globalExcludeFields` | `string[]`                                                      | `[...]`                    | Additional fields to redact globally.         |
| `access`              | `{ read?, delete? }`                                            | _(admin-only / immutable)_ | Access control rules.                         |
| `retention`           | `AuditRetentionOptions`                                         | `undefined`                | Log retention policy & Payload Jobs Queue.    |

---

## Retention & Native Jobs Queue

To automatically prune old audit logs, configure `retention`:

```typescript
auditPlugin({
  retention: {
    days: 60, // Retain logs for 60 days
    maxRecords: 10000, // Optional cap on total logs
    job: {
      enabled: true, // Injects 'pruneAuditLogs' into config.jobs.tasks
      taskSlug: "pruneAuditLogs",
      cron: "0 3 * * *", // Runs daily at 3:00 AM
    },
  },
});
```

A dedicated `/api/audit-logs/prune` endpoint is also created for administrative or webhook-based manual execution.

---

## License

MIT © ThreeStudio
