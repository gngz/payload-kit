# `@payload-kit/oidc`

OpenID Connect (OIDC) and SSO authentication plugin for Payload CMS with Discovery, PKCE S256, JWKS ID token verification, role mapping, and Admin UI login components.

## Install

```bash
pnpm add @payload-kit/oidc
```

Peer dependencies: `payload ^3.0.0`, `next >=15.0.0`, `react ^19.0.0`, `@payloadcms/ui ^3.0.0`.

## Entrypoints

| Import path                | Runtime                           | Main exports                                                                                                                                                                                  |
| -------------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@payload-kit/oidc`        | Server / config                   | `oidcPlugin`, `OIDC_LOGIN_BUTTON`, `OIDC_LOGIN_BUTTON_CLIENT`, `SSO_SETTINGS_GLOBAL_SLUG`, endpoint and default constants, crypto/discovery/token/role/settings/url helpers, TypeScript types |
| `@payload-kit/oidc/rsc`    | React Server Component            | `OidcLoginButtonServer`, `OidcLoginButtonServerProperties`                                                                                                                                    |
| `@payload-kit/oidc/client` | Client Component (`"use client"`) | `OidcLoginButton`, `OidcLoginButtonProperties`, `PayloadLockIcon`, `PayloadUserIcon`, `KeySsoIcon`, `ShieldSsoIcon`, `FingerprintSsoIcon`, `LoadingSpinnerIcon`                               |

Import map constants:

- `OIDC_LOGIN_BUTTON` = `"@payload-kit/oidc/rsc#OidcLoginButtonServer"`
- `OIDC_LOGIN_BUTTON_CLIENT` = `"@payload-kit/oidc/client#OidcLoginButton"`

## Minimal configuration

```ts
import { buildConfig } from "payload";
import { oidcPlugin } from "@payload-kit/oidc";

export default buildConfig({
  serverURL: process.env.NEXT_PUBLIC_SERVER_URL,
  plugins: [
    oidcPlugin({
      issuer: process.env.OIDC_ISSUER,
      clientId: process.env.OIDC_CLIENT_ID,
      clientSecret: process.env.OIDC_CLIENT_SECRET,
      autoCreateUser: true,
      allowedEmailDomains: ["example.com"],
      ui: {
        injection: "beforeLogin",
        providerIcon: "shield",
      },
      roleMapping: {
        claim: "groups",
        userField: "role",
        defaultRole: "editor",
        map: {
          "cms-admins": "admin",
          "cms-editors": "editor",
        },
      },
    }),
  ],
});
```

After enabling `ui.injection` (`"beforeLogin"` or `"afterLogin"`) or manually placing `OIDC_LOGIN_BUTTON` in `admin.components`, regenerate the import map:

```bash
pnpm payload generate:importmap
```

## Plugin options (`OidcPluginOptions<TRole>`)

| Option                      | Type                                                                      | Default                                     | Notes                                                                                 |
| --------------------------- | ------------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------- |
| `enabled`                   | `boolean`                                                                 | `true`                                      | Set to `false` to skip plugin registration                                            |
| `issuer`                    | `string`                                                                  | required when enabled                       | Base issuer URL; fetches `/.well-known/openid-configuration`                          |
| `clientId`                  | `string`                                                                  | required when enabled                       | Registered OAuth2/OIDC client ID                                                      |
| `clientSecret`              | `string`                                                                  | `undefined`                                 | Optional for public PKCE clients                                                      |
| `scopes`                    | `string[]`                                                                | `["openid", "profile", "email", "groups"]`  | Requested OAuth2 scopes                                                               |
| `redirectUri`               | `string`                                                                  | `${serverURL}/api/sso/callback`             | Must match the callback URL registered in the IdP                                     |
| `userCollectionSlug`        | `string`                                                                  | `"users"`                                   | Auth collection to log into and provision                                             |
| `autoCreateUser`            | `boolean`                                                                 | `false`                                     | When `false`, only pre-existing users can sign in                                     |
| `stateSigningSecret`        | `string`                                                                  | Derived from `payload.secret` (HKDF-SHA512) | Optional dedicated secret for HMAC-SHA512 `state` signing                             |
| `allowedAlgorithms`         | `string[]`                                                                | `DEFAULT_ALLOWED_ASYMMETRIC_ALGORITHMS`     | Allowed asymmetric JWS algorithms (includes RFC 9964 `ML-DSA-44/65/87`; blocks `HS*`) |
| `allowedEmailDomains`       | `string[]`                                                                | `undefined`                                 | Optional email domain allowlist                                                       |
| `requireVerifiedEmail`      | `boolean`                                                                 | `true`                                      | Set `false` only for trusted IdPs omitting `email_verified`                           |
| `mapUserClaims`             | `(params) => Record<string, unknown> \| Promise<Record<string, unknown>>` | `undefined`                                 | Maps extra IdP claims into user fields on create/update                               |
| `ui`                        | `OidcUiOptions`                                                           | `undefined`                                 | Admin login button placement and styling                                              |
| `enableAdminSettingsGlobal` | `boolean`                                                                 | `false`                                     | Registers the `sso-settings` Global for runtime toggles and group mappings            |
| `adminGroup`                | `string \| Record<string, string>`                                        | `"Administration"`                          | Sidebar group for `sso-settings`                                                      |
| `settingsAccess`            | `{ read?: Access; update?: Access }`                                      | admin role check                            | Access overrides for `sso-settings`                                                   |
| `roleMapping`               | `OidcRoleMappingConfig<TRole>`                                            | `undefined`                                 | IdP claim-to-role mapping or custom resolver                                          |

### `ui` (`OidcUiOptions`)

| Option         | Type                                                                        | Default                                         |
| -------------- | --------------------------------------------------------------------------- | ----------------------------------------------- |
| `injection`    | `"manual" \| "beforeLogin" \| "afterLogin"`                                 | `"manual"`                                      |
| `buttonLabel`  | `string \| Record<string, string>`                                          | `{ pt: "Login com SSO", en: "Login with SSO" }` |
| `showDivider`  | `boolean`                                                                   | `true`                                          |
| `dividerText`  | `string \| Record<string, string>`                                          | `{ pt: "ou", en: "or" }`                        |
| `providerIcon` | `"lock" \| "user" \| "key" \| "shield" \| "fingerprint"`                    | `"lock"`                                        |
| `buttonStyle`  | `"secondary" \| "primary" \| "subtle" \| "transparent" \| "none" \| "pill"` | `"secondary"`                                   |
| `buttonSize`   | `"large" \| "medium" \| "small"`                                            | `"large"`                                       |
| `authorizeUrl` | `string`                                                                    | `${routes.api}/sso/authorize`                   |
| `className`    | `string`                                                                    | `undefined`                                     |
| `style`        | `Record<string, string \| number>`                                          | `undefined`                                     |
| `CustomButton` | `string`                                                                    | `undefined` (Payload import map path)           |

### `roleMapping` (`OidcRoleMappingConfig<TRole>`)

| Option             | Type                                                                                                  | Default     | Notes                                                                                |
| ------------------ | ----------------------------------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------ |
| `claim`            | `string`                                                                                              | `"groups"`  | Supports nested paths such as `"realm_access.roles"`                                 |
| `userField`        | `string`                                                                                              | `"role"`    | Single value or array field on the user collection                                   |
| `defaultRole`      | `TRole`                                                                                               | `undefined` | Fallback when no group matches; omitting rejects unmapped users when `map` is active |
| `map`              | `Record<string, TRole>`                                                                               | `undefined` | Maps IdP group names to Payload roles                                                |
| `resolveUserRoles` | `(params: OidcRoleResolverParameters) => Promise<Record<string, unknown>> \| Record<string, unknown>` | `undefined` | Custom resolver returning user fields to merge                                       |

## Endpoints and environment variables

Registered under Payload's API route prefix:

- `GET /api/sso/authorize` (`ENDPOINT_AUTHORIZE_PATH = "/sso/authorize"`)
- `GET /api/sso/callback` (`ENDPOINT_CALLBACK_PATH = "/sso/callback"`)

Recommended environment variables (the plugin reads values passed via options, so wire env vars in `payload.config.ts`):

```dotenv
NEXT_PUBLIC_SERVER_URL=https://cms.example.com
OIDC_ISSUER=https://id.example.com/application/o/cms/
OIDC_CLIENT_ID=your-client-id
OIDC_CLIENT_SECRET=your-client-secret
```

## Security behavior

- Uses PKCE S256, HKDF-SHA512 / HMAC-SHA512 signed `state` (with optional `stateSigningSecret`), and `nonce` stored in `HttpOnly` cookies (10-minute max age).
- Verifies ID tokens against the issuer's JWKS (`jose`), checking issuer, audience, expiry (60s clock skew), and nonce, supporting both classical asymmetric algorithms and post-quantum RFC 9964 `ML-DSA-44`/`ML-DSA-65`/`ML-DSA-87` (requires Node.js `>= 24.7.0` with OpenSSL 3.5+). `none` and `HS*` algorithms are always rejected. Pair with hybrid TLS (`X25519MLKEM768`) for HNDL mitigation and ensure reverse proxy header/cookie buffers accommodate larger ML-DSA signatures.
- Blocks account linking when `email_verified` is not `true` (`sso_unverified_email`).
- Sanitizes `returnTo` redirects to prevent open redirects.
