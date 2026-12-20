# `@payload-kit/totp`

RFC 6238 TOTP two-factor authentication (2FA/MFA) plugin for Payload CMS with zero runtime dependencies.

## Features

- **Zero runtime dependencies**: RFC 6238 TOTP, RFC 4226 HOTP, and RFC 4648 Base32 implemented directly with `node:crypto`.
- **Encrypted secrets at rest**: TOTP secrets are encrypted with AES-256-GCM using a domain-separated HKDF-SHA512 key.
- **Anti-replay & attempt limits**: Tracks `totpLastUsedCounter` to reject code reuse within the same 30s window, and caps failed verification attempts per challenge.
- **Single-use backup codes**: Generates `XXXX-XXXX` recovery codes stored as user-scoped HMAC-SHA256 digests and consumed on use.
- **Two-step login flow**: Issues a short-lived, signed `HttpOnly` challenge cookie instead of a Payload session cookie until TOTP verification succeeds.
- **Selective or global enforcement**: Opt-in by default, or enforce TOTP globally or per user (`enforce: true | ((user, req) => boolean)`).

## Installation

```bash
pnpm add @payload-kit/totp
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
    }),
  ],
});
```

## Endpoints

All endpoints are registered under `endpointPrefix` (default `/totp`, exposed at `/api/totp/*`):

| Method | Path                 | Description                                                          |
| ------ | -------------------- | -------------------------------------------------------------------- |
| `GET`  | `/totp/status`       | Returns `{ enabled, verifiedAt, remainingBackupCodes, required }`    |
| `POST` | `/totp/setup`        | Generates Base32 secret & `otpauth://` URI in a signed setup cookie  |
| `POST` | `/totp/verify-setup` | Verifies initial code, enables TOTP, returns one-time backup codes   |
| `POST` | `/totp/login`        | Password login returning `{ requiresTotp, requiresSetup }` or cookie |
| `POST` | `/totp/verify`       | Verifies TOTP or backup code and issues the Payload session cookie   |
| `POST` | `/totp/disable`      | Disables TOTP after verifying a valid TOTP or backup code            |
| `POST` | `/totp/backup-codes` | Regenerates backup codes after verifying a valid TOTP code           |

## License

MIT
