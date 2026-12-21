---
name: payload-kit
description: Install and configure @payload-kit/* plugins for Payload CMS: OIDC SSO authentication, RBAC roles and capabilities, audit logging and retention, password policies, and European Portuguese (pt-PT) Admin UI translations.
---

# payload-kit

Modular ESM plugins for Payload CMS (`^3.0.0`, Node `>= 20.0.0`, ESM). Next.js `>= 15.0.0` and React `^19.0.0` are required only for the `@payload-kit/oidc` Admin UI components.

## Choose the plugin reference

Read the matching reference file before writing `payload.config.ts` or collection access rules for a plugin:

| Package                        | Use for                                                                                               | Reference                                                      |
| ------------------------------ | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `@payload-kit/oidc`            | OpenID Connect SSO, PKCE S256, JWKS token verification, IdP group-to-role mapping, Admin login button | [references/oidc.md](references/oidc.md)                       |
| `@payload-kit/totp`            | RFC 6238 TOTP 2FA/MFA, AES-256-GCM encrypted secrets, anti-replay, single-use backup codes            | [references/totp.md](references/totp.md)                       |
| `@payload-kit/rbac`            | Roles, wildcard capabilities, inheritance, collection and field access guards, `Where` combinators    | [references/rbac.md](references/rbac.md)                       |
| `@payload-kit/audit-logs`      | Immutable audit trail, before/after field diffs, secret redaction, scheduled pruning                  | [references/audit-logs.md](references/audit-logs.md)           |
| `@payload-kit/password-policy` | Offline password validation rules on auth collections, localized errors, personal-info checks         | [references/password-policy.md](references/password-policy.md) |
| `@payload-kit/language-pt-pt`  | European Portuguese (`pt-PT`) Admin UI translations and deep dictionary overrides                     | [references/language-pt-pt.md](references/language-pt-pt.md)   |

For full docs online, see `https://payload-kit.pages.dev/llms.txt` and `https://payload-kit.pages.dev/llms-full.txt`.

## Critical gotchas

### `@payload-kit/oidc`

- Regenerate the Payload import map (`payload generate:importmap`) whenever `ui.injection` is `"beforeLogin"` or `"afterLogin"`, or when adding `OIDC_LOGIN_BUTTON` / `OIDC_LOGIN_BUTTON_CLIENT` to `admin.components`.
- Keep the Next.js subpath split intact: import `oidcPlugin`, types, and server utilities from `@payload-kit/oidc`; import `OidcLoginButtonServer` from `@payload-kit/oidc/rsc`; import `OidcLoginButton` and icons from `@payload-kit/oidc/client`.
- Set `serverURL` in `payload.config.ts` or pass `redirectUri` explicitly, since the default callback URL is `${serverURL}/api/sso/callback`.
- Account linking requires `email_verified: true` from the IdP, and `autoCreateUser` defaults to `false`. Without `roleMapping.defaultRole`, unmapped new users are rejected.
- Post-quantum `ML-DSA-44`/`ML-DSA-65`/`ML-DSA-87` (RFC 9964) `id_token` verification requires Node.js `>= 24.7.0` (OpenSSL 3.5+). Classical algorithms (`RS*`, `ES*`, `PS*`, `EdDSA`) continue to work on Node.js `>= 20.0.0`. `allowedAlgorithms` always rejects `"none"` and symmetric `HS*` algorithms.

### `@payload-kit/totp`

- Run `payload generate:importmap` and `payload generate:types` after enabling `totpPlugin` (unless `adminUi: false`).
- Keep the Next.js subpath split intact: import `totpPlugin` and helpers from `@payload-kit/totp`; Server Components (`TotpGuardServer`, `TotpVerifyView`, `TotpSetupView`) from `@payload-kit/totp/rsc`; Client Components (`TotpChallengeForm`, `TotpAccountField`) from `@payload-kit/totp/client`.
- Uses Payload's native `/admin/login` without a custom login endpoint; enforces a signed `__totp_verified` cookie (`__Host-` on HTTPS) across Admin views and collection access (`skipForOidc: true` by default).
- `@payload-kit/audit-logs` redacts `totpSecret`, `totpBackupCodes`, `totpLastUsedCounter`, `totpChallengeNonce`, and `totpFailedAttempts` by default.

### `@payload-kit/rbac`

- `and()` and `or()` compose both boolean rules and Payload `Where` filters. `not()` accepts boolean rules only and throws a `TypeError` if the wrapped rule returns a `Where` object.
- Prefer `createRbac(options)` when you want typed guards bound directly to your roles and capabilities without relying on the global registry.
- `superAdminRole` is opt-in (`undefined` by default); set it explicitly (e.g. `superAdminRole: "admin"`) to enable super-admin capability bypass. `anonymousRole` defaults to `undefined` (fail-closed for unauthenticated requests).

### `@payload-kit/audit-logs`

- Sensitive fields (`password`, `hash`, `salt`, `totpSecret`, `apiKey`, `apiKeyIndex`, `token`, `secret`, `clientSecret`, `accessToken`, `refreshToken`, `idToken`, snake_case variants, and Payload auth internals) are stripped automatically and case-insensitively via `DEFAULT_SENSITIVE_FIELDS`. Add custom sensitive fields to `globalExcludeFields` or per-collection `excludeFields`.
- Audit log deletion defaults to `() => false` (immutable). Prune old records through `retention` (Payload Jobs Queue task `pruneAuditLogs`) or `POST /api/<collectionSlug>/prune`.
- Client IP extraction defaults to `x-forwarded-for` / `x-real-ip` and does not trust `cf-connecting-ip` by default. Behind Cloudflare, Vercel, Fly, Fastly, or AWS ALB/Nginx, pass `resolveClientIp` using `clientIpResolvers` (e.g., `clientIpResolvers.cloudflare` or `clientIpResolvers.forwardedFor({ trustedHops: 1 })`).
- If `collections` or `globals` is omitted, all collections or globals in the Payload config are audited automatically.

### `@payload-kit/password-policy`

- `defaultLocale` defaults to `"pt"`. Set `defaultLocale: "en"` (or provide `resolveLocale`) in English apps.
- Providing `passwordRules` replaces the entire built-in ruleset and ignores rule flags and `extraRules`. Use `extraRules` to append custom checks to the defaults.

### `@payload-kit/language-pt-pt`

- Registers under `i18n.supportedLanguages["pt"]` by default, replacing Payload's Brazilian Portuguese dictionary.
- Pass `languageKey: "pt-PT"` to keep both `"pt"` (PT-BR) and `"pt-PT"` available side by side.
- Configure `i18n.fallbackLanguage` in `payload.config.ts` if you want Portuguese as the default Admin UI language.

## Setup completion check

Before finishing a plugin integration:

1. Verify every imported symbol and option name against the matching file in `references/`.
2. Run (or instruct the user to run) `payload generate:importmap` when `@payload-kit/oidc` Admin UI is enabled.
3. Run (or instruct the user to run) `payload generate:types` when adding collections or globals (`@payload-kit/audit-logs`, `@payload-kit/oidc` with `enableAdminSettingsGlobal: true`, or adding `rbac.roleField()` / `createRoleField()` to your users collection).
