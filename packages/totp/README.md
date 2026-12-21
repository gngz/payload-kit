# `@payload-kit/totp`

RFC 6238 TOTP two-factor authentication (2FA/MFA) plugin for Payload CMS with native Admin UI integration and zero runtime dependencies.

## Features

- **Native Payload Admin UI**: keeps `/admin/login` intact, redirects pending users to `/admin/totp-verify` or `/admin/totp-setup`, and injects a TOTP management panel into `/admin/account`.
- **Zero runtime dependencies**: RFC 6238 TOTP, RFC 4226 HOTP, and RFC 4648 Base32 implemented directly with `node:crypto`.
- **Encrypted secrets at rest**: AES-256-GCM encryption (`authTagLength: 16`) with domain-separated HKDF-SHA512 keys.
- **API & anti-replay protection**: wraps collection access until the signed `__totp_verified` cookie (`__Host-` on HTTPS) is present, enforces `totpLastUsedCounter`, and tracks failed attempts server-side.
- **Single-use backup codes**: `XXXX-XXXX` recovery codes stored as user-scoped HMAC-SHA256 digests and consumed on use.

## Installation

```bash
pnpm add @payload-kit/totp
pnpm payload generate:importmap
pnpm payload generate:types
```

## Quick start

```ts
import { buildConfig } from "payload";
import { totpPlugin } from "@payload-kit/totp";

export default buildConfig({
  plugins: [
    totpPlugin({
      issuer: "Acme CMS",
      userCollectionSlug: "users",
      enforce: false,
      skipForOidc: true,
    }),
  ],
});
```

## Endpoints

Registered under `endpointPrefix` (default `/totp`, exposed at `/api/totp/*`):

| Method | Path                 | Description                                                                 |
| ------ | -------------------- | --------------------------------------------------------------------------- |
| `GET`  | `/totp/status`       | Returns `{ enabled, verified, verifiedAt, remainingBackupCodes, required }` |
| `POST` | `/totp/setup`        | Generates Base32 secret & `otpauth://` URI in a signed setup cookie         |
| `POST` | `/totp/verify-setup` | Verifies initial code, enables TOTP, sets verified cookie, returns backups  |
| `POST` | `/totp/verify`       | Verifies TOTP or backup code and sets the signed `__totp_verified` cookie   |
| `POST` | `/totp/disable`      | Disables TOTP after verifying a valid code (blocked when enforced)          |
| `POST` | `/totp/backup-codes` | Regenerates backup codes after verifying a valid TOTP code                  |

## License

MIT
