# `@payload-kit/audit-logs`

Audit trail plugin for Payload CMS with field-level before/after diffs, document snapshots, automatic secret redaction, request metadata capture, and retention pruning via Payload Jobs Queue or HTTP endpoint.

## Install

```bash
pnpm add @payload-kit/audit-logs
```

Peer dependencies: `payload ^3.0.0`.

## Minimal configuration

```ts
import { buildConfig } from "payload";
import { auditPlugin } from "@payload-kit/audit-logs";

export default buildConfig({
  plugins: [
    auditPlugin({
      collections: {
        posts: { trackDiff: true, trackSnapshot: true },
        users: { excludeFields: ["recoveryCode"] },
      },
      globals: ["site-settings"],
      globalExcludeFields: ["internalApiSecret"],
      retention: {
        days: 90,
        maxRecords: 50_000,
        job: {
          enabled: true,
          cron: "0 3 * * *",
        },
      },
    }),
  ],
});
```

Run `payload generate:types` after adding the plugin so the generated `audit-logs` collection is included in `payload-types.ts`.

## Plugin options (`AuditPluginOptions`)

| Option                | Type                                                                                   | Default                                 | Notes                                                                                           |
| --------------------- | -------------------------------------------------------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `enabled`             | `boolean`                                                                              | `true`                                  | Set to `false` to disable the plugin                                                            |
| `collectionSlug`      | `string`                                                                               | `"audit-logs"`                          | Slug for the generated audit collection                                                         |
| `adminGroup`          | `false \| string \| { en: string; pt: string; [key: string]: string }`                 | `undefined`                             | Admin sidebar group                                                                             |
| `usersCollectionSlug` | `string`                                                                               | `"users"`                               | Auth collection linked to actors and login events                                               |
| `collections`         | `string[] \| Record<string, AuditCollectionOptions \| boolean>`                        | all collections                         | Collections to audit; omitting audits every collection in the config                            |
| `globals`             | `string[] \| Record<string, AuditCollectionOptions \| boolean>`                        | all globals                             | Globals to audit; omitting audits every global in the config                                    |
| `trackAuth`           | `boolean`                                                                              | `true`                                  | Logs authentication events on `usersCollectionSlug`                                             |
| `globalExcludeFields` | `string[]`                                                                             | `undefined`                             | Extra field names stripped across all audited collections and globals                           |
| `captureMetadata`     | `boolean`                                                                              | `true`                                  | Captures client IP address and User-Agent from requests                                         |
| `resolveClientIp`     | `(req: PayloadRequest) => string \| null \| undefined`                                 | `x-forwarded-for` / `x-real-ip`         | Custom client IP resolver (e.g. Cloudflare `cf-connecting-ip`); validated via `node:net` `isIP` |
| `access`              | `{ read?: Access; delete?: Access; prune?: ({ req }) => boolean \| Promise<boolean> }` | admin read/prune, `delete: () => false` | Access overrides for the audit collection and `/prune` endpoint                                 |
| `retention`           | `AuditRetentionOptions`                                                                | `undefined`                             | Age and record-count pruning plus Jobs Queue task                                               |

### Per-collection / per-global options (`AuditCollectionOptions`)

| Option          | Type       | Default                                                |
| --------------- | ---------- | ------------------------------------------------------ |
| `trackDiff`     | `boolean`  | `true`                                                 |
| `trackSnapshot` | `boolean`  | `false`                                                |
| `excludeFields` | `string[]` | `undefined`                                            |
| `includeFields` | `string[]` | `undefined` (allowlist: only listed fields are logged) |

### Retention options (`AuditRetentionOptions`)

| Option       | Type                                  | Default     |
| ------------ | ------------------------------------- | ----------- |
| `days`       | `number`                              | `90`        |
| `maxRecords` | `number`                              | `undefined` |
| `job`        | `AuditRetentionJobOptions \| boolean` | `true`      |

`AuditRetentionJobOptions`:

- `enabled` (default `true`): registers the task in `config.jobs.tasks`.
- `taskSlug` (default `"pruneAuditLogs"`).
- `cron` (optional cron schedule, for example `"0 3 * * *"`).
- `queue` (default `"default"`).
- `retries` (default `1`).

## Secret redaction and immutability

- `DEFAULT_SENSITIVE_FIELDS` strips sensitive keys recursively and case-insensitively before comparing diffs or saving snapshots, including `password`, `passwordHash`, `hash`, `salt`, `resetPasswordToken`, `resetPasswordExpiration`, `loginAttempts`, `lockUntil`, `_verificationToken`, `sessions`, `totpSecret`, `totpSecretVerified`, `apiKey`, `apiKeyIndex`, `api_key`, `token`, `secret`, `secretKey`, `secret_key`, `privateKey`, `private_key`, `webhookSecret`, `webhook_secret`, `clientSecret`, `client_secret`, `accessToken`, `access_token`, `refreshToken`, `refresh_token`, `idToken`, and `id_token`.
- `DEFAULT_INTERNAL_FIELDS` omits `updatedAt`, `createdAt`, `id`, `_id`, `__v` from diff calculations.
- Add project-specific secrets (for example webhook signing keys or PII fields) to `globalExcludeFields` or per-collection `excludeFields`.
- Audit records are immutable by default (`access.delete` returns `false`). Use `retention` or `POST /api/<collectionSlug>/prune` (restricted to admins of `usersCollectionSlug` by default) for cleanup.

## Additional exports

- `createAuditLogsCollection`, `createAuditGlobalAfterChangeHook`, `createPruneAuditLogsTask`
- `clientIpResolvers` (`cloudflare`, `vercel`, `fly`, `fastly`, `forwardedFor({ trustedHops })`, `header(nameOrNames)`)
- `calculateDiff`, `extractRequestMetadata`, `pruneAuditLogs`, `sanitizeData`
- `DEFAULT_SENSITIVE_FIELDS`, `DEFAULT_INTERNAL_FIELDS`
