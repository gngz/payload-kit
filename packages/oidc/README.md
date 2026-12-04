# @payload-kit/oidc

OpenID Connect (OIDC) and Single Sign-On (SSO) plugin for Payload CMS and Next.js App Router. Works with any OIDC Discovery compliant identity provider (Authentik, Keycloak, Pocket ID, Okta, Auth0, Google Workspace, Microsoft Entra ID) using Authorization Code Flow with PKCE (`S256`), `nonce` checks, JWKS signature verification via `jose`, and native Payload sessions.

## Installation

```bash
pnpm add @payload-kit/oidc
```

Peer dependencies: `payload` (`^3.0.0`), `@payloadcms/ui` (`^3.0.0`), `next` (`>=15.0.0`), `react` (`^19.0.0`).

## Usage

Set the provider environment variables:

```dotenv
OIDC_ISSUER_URL=https://id.example.com
OIDC_CLIENT_ID=payload-cms
OIDC_CLIENT_SECRET=optional-client-secret-if-confidential
OIDC_AUTO_CREATE_USER=false
```

Register `oidcPlugin` in `payload.config.ts`:

```ts
import { buildConfig } from "payload";
import { oidcPlugin } from "@payload-kit/oidc";

export default buildConfig({
  plugins: [
    oidcPlugin({
      enabled: Boolean(process.env.OIDC_ISSUER_URL && process.env.OIDC_CLIENT_ID),
      issuer: process.env.OIDC_ISSUER_URL,
      clientId: process.env.OIDC_CLIENT_ID,
      clientSecret: process.env.OIDC_CLIENT_SECRET,
      autoCreateUser: false,
      enableAdminSettingsGlobal: true,
      adminGroup: "Administration",
      ui: {
        injection: "beforeLogin",
        buttonLabel: { pt: "Iniciar sessão com SSO", en: "Sign in with SSO" },
        providerIcon: "fingerprint",
      },
      roleMapping: {
        claim: "groups",
        userField: "role",
        map: {
          admin: "admin",
          admins: "admin",
        },
      },
    }),
  ],
});
```

When `enabled` is `false`, or when `issuer` or `clientId` is omitted, the plugin returns the Payload config unchanged and registers no SSO endpoints.

## Configuration options

| Option                      | Type                                                                      | Default                                     | Description                                                                                                                                                                                       |
| :-------------------------- | :------------------------------------------------------------------------ | :------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `enabled`                   | `boolean`                                                                 | `true`                                      | Enables or disables the plugin.                                                                                                                                                                   |
| `issuer`                    | `string \| undefined`                                                     | required                                    | Base URL of the OIDC provider (`/.well-known/openid-configuration`).                                                                                                                              |
| `clientId`                  | `string \| undefined`                                                     | required                                    | Registered OIDC client ID.                                                                                                                                                                        |
| `clientSecret`              | `string`                                                                  | `undefined`                                 | Client secret for confidential OIDC clients.                                                                                                                                                      |
| `scopes`                    | `string[]`                                                                | `["openid", "profile", "email", "groups"]`  | OAuth2/OIDC scopes requested during authorization.                                                                                                                                                |
| `redirectUri`               | `string`                                                                  | `${serverURL}/api/sso/callback`             | Callback URL registered with the identity provider.                                                                                                                                               |
| `userCollectionSlug`        | `string`                                                                  | `"users"`                                   | Slug of the Payload auth collection.                                                                                                                                                              |
| `autoCreateUser`            | `boolean`                                                                 | `false`                                     | Creates a Payload user record on first SSO login when `true`.                                                                                                                                     |
| `stateSigningSecret`        | `string`                                                                  | Derived from `payload.secret` (HKDF-SHA512) | Optional dedicated secret for HMAC-SHA512 `state` signing; defaults to a domain-separated key derived from `payload.secret`.                                                                      |
| `allowedAlgorithms`         | `string[]`                                                                | `DEFAULT_ALLOWED_ASYMMETRIC_ALGORITHMS`     | Asymmetric JWS algorithms accepted for `id_token` verification (includes classical RSA/ECDSA/EdDSA and RFC 9964 `ML-DSA-44/65/87`; rejects `none` and `HS*`).                                     |
| `allowedEmailDomains`       | `string[]`                                                                | `undefined`                                 | Restricts SSO login to the listed email domains.                                                                                                                                                  |
| `requireVerifiedEmail`      | `boolean`                                                                 | `true`                                      | Requires `email_verified === true` before linking to an existing local user by email.                                                                                                             |
| `mapUserClaims`             | `(params) => Record<string, unknown> \| Promise<Record<string, unknown>>` | `undefined`                                 | Optional callback returning extra fields to merge into the user document on create/update.                                                                                                        |
| `enableAdminSettingsGlobal` | `boolean`                                                                 | `false`                                     | Registers an `sso-settings` global for runtime control of `enabled`, `autoCreateUser`, button labels, and `groupMappings`.                                                                        |
| `adminGroup`                | `string \| Record<string, string>`                                        | `"Administration"`                          | Admin navigation group for `sso-settings`.                                                                                                                                                        |
| `settingsAccess`            | `{ read?, update? }`                                                      | admin role check                            | Access control overrides for `sso-settings`.                                                                                                                                                      |
| `ui`                        | `OidcUiOptions`                                                           | `{ injection: "manual" }`                   | Login button placement (`manual`, `beforeLogin`, `afterLogin`), `buttonLabel`, `showDivider`, `dividerText`, `providerIcon` (`lock`, `user`, `key`, `shield`, `fingerprint`), and `CustomButton`. |
| `roleMapping`               | `OidcRoleMappingConfig`                                                   | `undefined`                                 | Maps claims (`claim`, supporting dot-notation like `realm_access.roles`) to `userField` via `map`, `defaultRole`, or a custom `resolveUserRoles` callback.                                        |

## Subpath exports and RSC boundary

The package splits server config, RSC wrapper, and client button across three entry points to preserve the Next.js App Router boundary:

- `@payload-kit/oidc`: `oidcPlugin`, endpoint and component constants (`OIDC_LOGIN_BUTTON`, `OIDC_LOGIN_BUTTON_CLIENT`), crypto/token/discovery/role helpers, and TypeScript types.
- `@payload-kit/oidc/rsc`: `OidcLoginButtonServer` (Server Component referenced by `OIDC_LOGIN_BUTTON`). Hides itself automatically when `/api/sso/authorize` is inactive or `sso-settings.enabled` is `false`.
- `@payload-kit/oidc/client`: `OidcLoginButton` (`"use client"` component referenced by `OIDC_LOGIN_BUTTON_CLIENT`).

## Auth flow and security behavior

```mermaid
sequenceDiagram
  autonumber
  actor User as Browser
  participant App as Payload (@payload-kit/oidc)
  participant IdP as OIDC Provider (IdP)

  User->>App: GET /api/sso/authorize?returnTo=/admin
  App->>IdP: GET /.well-known/openid-configuration (cached)
  IdP-->>App: Discovery metadata (authorization, token, jwks_uri, userinfo)
  App-->>User: 302 Redirect to IdP (PKCE S256, signed state, nonce)<br/>Set-Cookie: __sso_state, __sso_verifier, __sso_nonce, __sso_return_to

  User->>IdP: Authenticate & consent
  IdP-->>User: 302 Redirect /api/sso/callback?code=...&state=...

  User->>App: GET /api/sso/callback (with temporary HttpOnly cookies)
  App->>App: Verify HMAC-SHA512 state & cookie match
  App->>IdP: POST token_endpoint (code + code_verifier + client credentials)
  IdP-->>App: id_token + access_token
  App->>IdP: GET jwks_uri (cached)
  IdP-->>App: JWKS public keys (RS*/ES*/PS*/EdDSA / ML-DSA-44/65/87)
  App->>App: Verify id_token signature, iss, aud, azp, exp, nbf, nonce<br/>Log verified idTokenAlg & idTokenKid (debug)
  opt userinfo_endpoint configured
    App->>IdP: GET userinfo_endpoint (Bearer access_token)
    IdP-->>App: UserInfo claims
    App->>App: Assert userinfo.sub === id_token.sub
  end
  App->>App: Enforce email domain, email_verified, roleMapping & user sync<br/>Run beforeLogin / afterLogin hooks & create Payload session
  App-->>User: 302 Redirect to sanitized returnTo<br/>Set-Cookie: payload-token & clear temporary SSO cookies
```

1. `GET /api/sso/authorize` checks runtime settings, fetches and caches OIDC discovery metadata (HTTPS required in production), generates PKCE (`S256`), HMAC-SHA512 signed `state` (via HKDF-SHA512 key separation from `payload.secret` or `stateSigningSecret`), and `nonce`, stores them in `HttpOnly`, `SameSite=Lax` cookies (`__sso_state`, `__sso_verifier`, `__sso_nonce`, `__sso_return_to`), and redirects to the provider.
2. `GET /api/sso/callback` verifies `state` and its HMAC signature, exchanges `code` and `code_verifier` at `token_endpoint`, verifies the `id_token` signature against `jwks_uri` (`iss`, `aud`, `exp`, `nbf` with 60s skew, `nonce`) using `allowedAlgorithms` (supporting classical RSA/ECDSA/EdDSA and post-quantum RFC 9964 `ML-DSA-44`/`ML-DSA-65`/`ML-DSA-87` on Node.js `>= 24.7.0` with OpenSSL 3.5+), logs the verified `idTokenAlg` and `idTokenKid` at debug level, checks `userinfo.sub === id_token.sub` when `userinfo_endpoint` is present, enforces `allowedEmailDomains`, resolves roles, runs `beforeLogin` and `afterLogin` hooks, creates a Payload session with `addSessionToUser`, and sets the Payload auth cookie.
3. For post-quantum deployments, pair ML-DSA ID tokens with hybrid TLS (`X25519MLKEM768`) at your edge/reverse proxy and Node.js runtime to mitigate Harvest Now, Decrypt Later (HNDL), and ensure reverse proxy HTTP header and cookie buffers accommodate larger ML-DSA signatures.
4. Linking an incoming OIDC identity to an existing local user by email requires `claims.email_verified === true`.
5. When `roleMapping.defaultRole` is omitted, unmapped new users are rejected instead of falling back to `"admin"`.
6. The plugin adds `oidcSub`, `authProvider`, and `lastOidcLogin` to the auth collection with API write access disabled (`create: () => false`, `update: () => false`).
7. Post-login `returnTo` paths are sanitized against origin parsing, and login error banners only accept codes in `KNOWN_SSO_ERROR_CODES`.
8. Local TOTP plugins (such as `payload-totp`) continue to enforce their verification or setup step on admin routes after OIDC login.

## License

MIT
