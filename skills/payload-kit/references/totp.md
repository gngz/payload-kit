# `@payload-kit/totp`

Zero-dependency RFC 6238 TOTP two-factor authentication (2FA/MFA) plugin for Payload CMS auth collections with AES-256-GCM secret encryption, anti-replay protection, single-use backup codes, and two-step login endpoints.

## Install

```bash
pnpm add @payload-kit/totp
```

Peer dependencies: `payload ^3.43.0`.

## Minimal configuration

```ts
import { buildConfig } from "payload";
import { totpPlugin } from "@payload-kit/totp";

export default buildConfig({
  plugins: [
    totpPlugin({
      issuer: "Acme CMS",
      userCollectionSlug: "users",
    }),
  ],
});
```

## Plugin options (`TotpPluginOptions`)

| Option                   | Type                                  | Default          | Notes                                                                    |
| ------------------------ | ------------------------------------- | ---------------- | ------------------------------------------------------------------------ |
| `enabled`                | `boolean`                             | `true`           | Set to `false` to disable the plugin                                     |
| `userCollectionSlug`     | `string`                              | `"users"`        | Target Payload auth collection slug                                      |
| `issuer`                 | `string`                              | `"Payload CMS"`  | Issuer label embedded in `otpauth://` URIs                               |
| `period`                 | `number`                              | `30`             | TOTP time step in seconds                                                |
| `digits`                 | `6 \| 8`                              | `6`              | Number of TOTP digits                                                    |
| `algorithm`              | `"SHA1" \| "SHA256" \| "SHA512"`      | `"SHA1"`         | HMAC algorithm                                                           |
| `window`                 | `number`                              | `1`              | Accepted clock-skew steps (`+/- window`)                                 |
| `backupCodeCount`        | `number`                              | `8`              | Single-use backup codes generated on setup/regeneration (`0` disables)   |
| `enforce`                | `boolean \| ((user, req) => boolean)` | `false`          | Require TOTP enrollment globally or per user                             |
| `encryptionSecret`       | `string`                              | `payload.secret` | Dedicated secret for AES-256-GCM secret encryption                       |
| `tokenSigningSecret`     | `string`                              | `payload.secret` | Dedicated secret for signing `__totp_pending` and `__totp_setup` cookies |
| `pendingTokenTtlSeconds` | `number`                              | `300`            | Pending MFA login cookie TTL in seconds                                  |
| `setupTokenTtlSeconds`   | `number`                              | `600`            | Pending setup cookie TTL in seconds                                      |
| `maxPendingAttempts`     | `number`                              | `5`              | Max failed verification attempts per login challenge                     |
| `endpointPrefix`         | `string`                              | `"/totp"`        | Prefix relative to `routes.api`                                          |

## Endpoints

- `GET /api/totp/status` — `{ enabled, verifiedAt, remainingBackupCodes, required }`
- `POST /api/totp/setup` — returns `{ secret, otpauthUrl, issuer, algorithm, digits, period }` and sets signed `__totp_setup` cookie
- `POST /api/totp/verify-setup` — accepts `{ code }`, enables TOTP, returns `{ enabled: true, backupCodes }` (and mints Payload session when completing enforced login setup)
- `POST /api/totp/login` — accepts `{ email, password, returnTo? }`, returns `{ requiresTotp, requiresSetup }` with `__totp_pending` cookie or issues Payload session cookie directly when TOTP is inactive and not enforced
- `POST /api/totp/verify` — accepts `{ code }` (TOTP or backup code), validates anti-replay, clears `__totp_pending`, mints native Payload session cookie
- `POST /api/totp/disable` — accepts `{ code }` (TOTP or backup code), clears TOTP fields (returns `403` when `enforce` requires TOTP for the user)
- `POST /api/totp/backup-codes` — accepts `{ code }` (valid TOTP code only), replaces stored backup code hashes and returns `{ backupCodes }`

## Additional exports

- `extendUserCollection`, `resolveTotpPluginOptions`, `TOTP_FIELDS`
- `generateTotpSecret`, `generateHotpCode`, `generateTotpCode`, `getTotpCounter`, `verifyTotpCode`, `buildOtpauthUri`
- `base32Encode`, `base32Decode`
- `encryptTotpSecret`, `decryptTotpSecret`, `generateBackupCodes`, `hashBackupCode`, `verifyAndConsumeBackupCode`, `signPendingToken`, `verifyPendingToken`
