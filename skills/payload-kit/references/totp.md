# `@payload-kit/totp`

Zero-dependency RFC 6238 TOTP two-factor authentication (2FA/MFA) plugin for Payload CMS with native Admin UI integration (`/rsc` + `/client`), AES-256-GCM secret encryption, anti-replay protection, and single-use backup codes.

## Install

```bash
pnpm add @payload-kit/totp
```

Peer dependencies: `payload ^3.43.0`, `@payloadcms/ui ^3.43.0`, `next ^15.0.0 || ^16.0.0`, `react ^19.0.0`.

## Minimal configuration

```ts
import { buildConfig } from "payload";
import { totpPlugin } from "@payload-kit/totp";

export default buildConfig({
  plugins: [
    totpPlugin({
      issuer: "Acme CMS",
      userCollectionSlug: "users",
      skipForOidc: true,
    }),
  ],
});
```

Run `payload generate:importmap` and `payload generate:types` after enabling `totpPlugin` (unless `adminUi: false`).

## Exports & subpath boundaries

- `@payload-kit/totp`: `totpPlugin`, `extendUserCollection`, `isRequestTotpVerified`, `resolveTotpPluginOptions`, TOTP/HOTP/Base32/crypto helpers, constants (`TOTP_GUARD_COMPONENT`, `TOTP_VERIFY_VIEW`, `TOTP_SETUP_VIEW`, `TOTP_ACCOUNT_FIELD`, `TOTP_FIELDS`, `HTTP_STATUS`).
- `@payload-kit/totp/rsc`: `TotpGuardServer`, `TotpVerifyView`, `TotpSetupView`.
- `@payload-kit/totp/client`: `TotpChallengeForm`, `TotpAccountField`.

## Endpoints

- `GET /api/totp/status` — `{ enabled, verified, verifiedAt, remainingBackupCodes, required }`
- `POST /api/totp/setup` — returns `{ secret, otpauthUrl, issuer, algorithm, digits, period }` and sets `__totp_setup` cookie
- `POST /api/totp/verify-setup` — accepts `{ code }`, enables TOTP, sets `__totp_verified` cookie, returns `{ enabled: true, backupCodes }`
- `POST /api/totp/verify` — accepts `{ code }` (TOTP or backup code), enforces anti-replay and server-side attempt limits, sets `__totp_verified` cookie
- `POST /api/totp/disable` — accepts `{ code }`, clears TOTP fields and `__totp_verified` cookie (`403` when enforced)
- `POST /api/totp/backup-codes` — accepts `{ code }` (TOTP code only), replaces stored backup code hashes and returns `{ backupCodes }`
