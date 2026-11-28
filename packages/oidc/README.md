# @payload-kit/oidc

A secure **Universal OpenID Connect (OIDC) & Single Sign-On (SSO)** plugin for **Payload CMS v3** and **Next.js 16 (App Router)**.

Provides plug-and-play SSO authentication with any standard OIDC Identity Provider (e.g., Authentik, Keycloak, Pocket ID, Okta, Auth0, Google Workspace, Azure AD) featuring PKCE (`S256`), `nonce` replay protection, cryptographic JWKS `id_token` verification via `jose`, anti-Account Takeover (ATO) protections, dynamic role mapping, and native Payload session management.

---

## Key Features

- **Universal OIDC Compatibility**: Works with any OpenID Connect Discovery compliant IdP (`/.well-known/openid-configuration`) with in-memory metadata caching and HTTPS enforcement in production.
- **PKCE, State & Nonce Hardening**: Implements Authorization Code Flow with PKCE (`S256`), HMAC-SHA256 signed `state`, and cryptographic `nonce` stored in `HttpOnly`, `SameSite=Lax` cookies.
- **JWKS Cryptographic Verification**: Verifies `id_token` signatures against the IdP's `jwks_uri` via `jose`, checking `iss`, `aud`, `exp`, `nbf` (60s clock skew), `nonce`, and `userinfo.sub === id_token.sub`.
- **Account Takeover (ATO) Defense**: Strictly validates `claims.email_verified === true` before linking incoming OIDC identities to existing local user accounts.
- **Fail-Closed Least Privilege**: Does not assign `"admin"` as a fallback role when `defaultRole` is omitted; unmapped new users are rejected unless explicitly allowed.
- **Payload 3 Native Sessions**: Integrated with Payload 3's `addSessionToUser` (`payload/shared`), `beforeLogin`/`afterLogin` lifecycle hooks, and native cookie generation.
- **Role Mapping & Sync**: Maps IdP groups/roles (`groups`, `roles`, or dot-notation paths like `realm_access.roles`) to Payload roles or supports custom `resolveUserRoles` callbacks.
- **Field-Level Protection**: Injects `oidcSub`, `authProvider`, and `lastOidcLogin` into the auth collection with read-only API field access (`create: () => false`, `update: () => false`).
- **Open Redirect & Error Spoofing Protection**: Sanitizes post-login `returnTo` paths via URL origin parsing and restricts login error banners to an explicit allowlist (`KNOWN_SSO_ERROR_CODES`).
- **Dynamic `sso-settings` Global**: Optional CMS Global allowing runtime control over `enabled`, `autoCreateUser`, localized button labels (`buttonLabelPt` / `buttonLabelEn`), and `groupMappings`.

---

## Installation & Setup

### 1. Configure Environment Variables

```dotenv
OIDC_ISSUER_URL=https://id.example.com
OIDC_CLIENT_ID=payload-cms
OIDC_CLIENT_SECRET=optional-client-secret-if-confidential
OIDC_AUTO_CREATE_USER=false
```

### 2. Register the Plugin

```typescript
import { buildConfig } from "payload";
import { oidcPlugin } from "@payload-kit/oidc";

export default buildConfig({
  // ...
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
        buttonLabel: { pt: "Login com SSO", en: "Login with SSO" },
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

> **Note**: If `enabled: false` or `issuer` / `clientId` are omitted, the plugin leaves the Payload config untouched without registering SSO endpoints. When using `OidcLoginButtonServer` (`OIDC_LOGIN_BUTTON`) directly in `admin.components.beforeLogin`, the button automatically hides itself whenever the `/sso/authorize` endpoint is inactive or `sso-settings.enabled` is `false`.

---

## Configuration Options (`OidcPluginOptions`)

| Option                      | Type                    | Default                                    | Description                                                                                                                                                                                  |
| :-------------------------- | :---------------------- | :----------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`                   | `boolean`               | `true`                                     | Global toggle for the plugin.                                                                                                                                                                |
| `issuer`                    | `string \| undefined`   | _Required_                                 | Base URL of the OIDC provider (`/.well-known/openid-configuration`).                                                                                                                         |
| `clientId`                  | `string \| undefined`   | _Required_                                 | Registered OIDC client ID.                                                                                                                                                                   |
| `clientSecret`              | `string`                | `undefined`                                | Optional client secret for confidential clients.                                                                                                                                             |
| `scopes`                    | `string[]`              | `['openid', 'profile', 'email', 'groups']` | OAuth2/OIDC scopes requested during authorization.                                                                                                                                           |
| `redirectUri`               | `string`                | `${serverURL}/api/sso/callback`            | Explicit callback URL registered with the IdP.                                                                                                                                               |
| `userCollectionSlug`        | `string`                | `'users'`                                  | Slug of the auth collection in Payload CMS.                                                                                                                                                  |
| `autoCreateUser`            | `boolean`               | `false`                                    | Whether first-time SSO users are auto-provisioned.                                                                                                                                           |
| `allowedEmailDomains`       | `string[]`              | `undefined`                                | Optional allowlist of email domains.                                                                                                                                                         |
| `enableAdminSettingsGlobal` | `boolean`               | `false`                                    | Registers and honors the `sso-settings` CMS Global at runtime.                                                                                                                               |
| `adminGroup`                | `string`                | `'Administration'`                         | Admin navigation group for `sso-settings`.                                                                                                                                                   |
| `settingsAccess`            | `{ read?, update? }`    | Admin role check                           | Optional access control overrides for reading and updating the `sso-settings` Global.                                                                                                        |
| `ui`                        | `OidcUiOptions`         | `{ injection: 'manual' }`                  | Button injection mode (`manual`, `beforeLogin`, `afterLogin`), `buttonLabel`, `showDivider`, `dividerText`, `providerIcon` (`lock`, `user`, `key`, `shield`, `fingerprint`), `CustomButton`. |
| `roleMapping`               | `OidcRoleMappingConfig` | `undefined`                                | Configures `claim`, `userField`, `defaultRole`, `map`, or custom `resolveUserRoles`.                                                                                                         |

---

## Security Architecture

### 1. Authorization Flow (`/api/sso/authorize`)

1. Checks runtime settings (`sso-settings.enabled`).
2. Fetches and validates the OIDC discovery document (HTTPS required in production).
3. Generates PKCE `code_verifier` / `code_challenge` (`S256`), HMAC-SHA256 signed `state`, and `nonce`.
4. Stores `__sso_state`, `__sso_verifier`, `__sso_nonce`, and sanitized `__sso_return_to` in `HttpOnly`, `SameSite=Lax` cookies.
5. Redirects to the IdP `authorization_endpoint`.

### 2. Callback Verification (`/api/sso/callback`)

1. Verifies incoming `state` against `__sso_state` and HMAC signature.
2. Exchanges `code` + `code_verifier` at `token_endpoint` (RFC 6749 encoded `Basic` auth if `clientSecret` is provided).
3. Verifies `id_token` signature against `jwks_uri` (`jose`), validating `iss`, `aud`, `exp`, `nbf`, and `nonce`.
4. Fetches `userinfo_endpoint` (if configured) and verifies `userinfo.sub === id_token.sub`.
5. Enforces `allowedEmailDomains` and requires `email_verified === true` before linking any existing local user by email.
6. Resolves roles, updates/creates the user document, creates a Payload session via `addSessionToUser()`, executes `beforeLogin` / `afterLogin` hooks, and sets the Payload auth cookie.

> **Note on Local TOTP**: Users authenticating through OIDC receive a Payload session directly after cryptographic verification by the Identity Provider, skipping Payload's local password form (if `payload-totp` is installed and enrolled or forced, Payload still enforces the TOTP verification/setup step on admin routes).

---

## Testing

```bash
pnpm test
```

## License

MIT © gngz
