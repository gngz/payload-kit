# @payload-kit/audit-logs

Audit trail plugin for Payload CMS. Adds a read-only `audit-logs` collection that records `create`, `update`, `delete`, `login`, and `logout` events across monitored collections and globals, with field-level diffs, actor metadata, and redaction of sensitive fields.

## Installation

```bash
pnpm add @payload-kit/audit-logs
```

Peer dependency: `payload` (`^3.0.0`).

## Usage

Register `auditPlugin` in `payload.config.ts`:

```ts
import { buildConfig } from "payload";
import { auditPlugin } from "@payload-kit/audit-logs";

export default buildConfig({
  plugins: [
    auditPlugin({
      collections: {
        orders: { trackDiff: true, trackSnapshot: true },
        inventory: { trackDiff: true },
        media: { trackDiff: false },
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

## Configuration options

| Option                | Type                                                            | Default                           | Description                                                                                                                |
| :-------------------- | :-------------------------------------------------------------- | :-------------------------------- | :------------------------------------------------------------------------------------------------------------------------- |
| `enabled`             | `boolean`                                                       | `true`                            | Enables or disables the plugin. When `false`, returns the config unchanged.                                                |
| `collectionSlug`      | `string`                                                        | `"audit-logs"`                    | Slug for the generated audit collection.                                                                                   |
| `adminGroup`          | `false \| string \| Record<string, string>`                     | `undefined`                       | Sidebar group in the Payload Admin panel.                                                                                  |
| `usersCollectionSlug` | `string`                                                        | `"users"`                         | Slug of the auth collection used for actor relations and auth hooks.                                                       |
| `collections`         | `string[] \| Record<string, AuditCollectionOptions \| boolean>` | all collections                   | Collections to monitor. Per-collection options support `trackDiff`, `trackSnapshot`, `excludeFields`, and `includeFields`. |
| `globals`             | `string[] \| Record<string, AuditCollectionOptions \| boolean>` | all globals                       | Globals to monitor.                                                                                                        |
| `trackAuth`           | `boolean`                                                       | `true`                            | Records `login` and `logout` events on `usersCollectionSlug`.                                                              |
| `captureMetadata`     | `boolean`                                                       | `true`                            | Captures client IP and `User-Agent` headers from the request.                                                              |
| `resolveClientIp`     | `(req: PayloadRequest) => string \| null \| undefined`          | `x-forwarded-for` / `x-real-ip`   | Custom client IP resolver (e.g. Cloudflare `cf-connecting-ip` or right-most trusted proxy hop). Output is validated as IP. |
| `globalExcludeFields` | `string[]`                                                      | built-in sensitive list           | Additional field names redacted across all monitored collections and globals.                                              |
| `access`              | `{ read?, delete?, prune? }`                                    | admin-only read, immutable writes | Overrides access control for reading logs, deleting logs, and calling `/prune`.                                            |
| `retention`           | `AuditRetentionOptions`                                         | `undefined`                       | Log retention limits and optional Payload Jobs Queue task.                                                                 |

## Reverse proxies and client IP resolution

By default, `@payload-kit/audit-logs` resolves client IPs from `x-forwarded-for` (first entry) and falls back to `x-real-ip`. Provider-specific headers such as `cf-connecting-ip` are not read by default to avoid header spoofing outside that provider.

Use `clientIpResolvers` presets or pass a custom `resolveClientIp(req)` callback:

```ts
import { auditPlugin, clientIpResolvers } from "@payload-kit/audit-logs";

// Behind Cloudflare (`cf-connecting-ip`)
auditPlugin({ resolveClientIp: clientIpResolvers.cloudflare });

// Behind AWS ALB / Nginx / Caddy (1 trusted proxy appending to `x-forwarded-for`)
auditPlugin({ resolveClientIp: clientIpResolvers.forwardedFor({ trustedHops: 1 }) });

// Behind Vercel (`x-vercel-forwarded-for`), Fly.io (`fly-client-ip`), Fastly (`fastly-client-ip`), or a custom header
auditPlugin({ resolveClientIp: clientIpResolvers.vercel });
auditPlugin({ resolveClientIp: clientIpResolvers.header("true-client-ip") });
```

## Retention and pruning

Configure `retention` to prune older entries by age (`days`), total count (`maxRecords`), or both. Setting `job.enabled: true` registers a Payload Jobs Queue task and exposes `POST /api/<collectionSlug>/prune` for manual or webhook runs.

```ts
auditPlugin({
  retention: {
    days: 60,
    maxRecords: 10000,
    job: {
      enabled: true,
      taskSlug: "pruneAuditLogs",
      cron: "0 3 * * *",
    },
  },
});
```

## Behavior and gotchas

- Default access rules block API writes on the audit collection (`create`, `update`, and `delete` return `false`).
- Sensitive fields (passwords, hashes, salts, reset tokens, and TOTP secrets) are stripped from diffs and snapshots before storage.
- Hooks pass `req` through so audit writes share the active database transaction.
- Set `req.context.skipAudit = true` on internal Local API calls when you want to bypass audit logging or avoid recursive hooks.
- Admin UI labels ship in English (`en`) and European Portuguese (`pt`).

## License

MIT
