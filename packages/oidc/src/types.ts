import type { Access, Payload, PayloadRequest } from "payload";

/**
Standard OIDC user claims extracted from id_token or userinfo endpoint.
*/
export interface OidcUserClaims {
  /**
  Unique subject identifier within the issuer.
  */
  sub: string;
  /**
  Token issuer identifier.
  */
  iss?: string;
  /**
  Token audience(s).
  */
  aud?: string | string[];
  /**
  Expiration timestamp (seconds since epoch).
  */
  exp?: number;
  /**
  Not-before timestamp (seconds since epoch).
  */
  nbf?: number;
  /**
  Nonce binding the ID token to the authorization request.
  */
  nonce?: string;
  /**
  Primary user email address.
  */
  email?: string;
  /**
  Whether the email was verified by the provider.
  */
  email_verified?: boolean;
  /**
  Full name.
  */
  name?: string;
  /**
  Given/first name.
  */
  given_name?: string;
  /**
  Family/last name.
  */
  family_name?: string;
  /**
  Preferred username.
  */
  preferred_username?: string;
  /**
  Group memberships (supported by OIDC providers like Authentik, Keycloak, etc.).
  */
  groups?: string[];
  /**
  Dynamic claim properties.
  */
  [key: string]: unknown;
}

/**
OpenID Connect Discovery Document (`/.well-known/openid-configuration`).
*/
export interface OidcDiscoveryDocument {
  /**
  The issuer identifier URL.
  */
  issuer: string;
  /**
  OAuth2 / OIDC authorization endpoint URL.
  */
  authorization_endpoint: string;
  /**
  OAuth2 / OIDC token exchange endpoint URL.
  */
  token_endpoint: string;
  /**
  Optional userinfo endpoint URL.
  */
  userinfo_endpoint?: string;
  /**
  JSON Web Key Set endpoint URL.
  */
  jwks_uri?: string;
  /**
  Additional discovery properties.
  */
  [key: string]: unknown;
}

/**
Document structure of the `sso-settings` Payload Global.
*/
export interface SsoSettingsDocument {
  /**
  Master toggle for SSO authentication.
  */
  enabled?: boolean | null;
  /**
  Portuguese login button label override.
  */
  buttonLabelPt?: string | null;
  /**
  English login button label override.
  */
  buttonLabelEn?: string | null;
  /**
  Whether to automatically provision new users on first SSO login.
  */
  autoCreateUser?: boolean | null;
  /**
  Dynamic IdP group-to-role mapping entries.
  */
  groupMappings?: Array<{
    oidcGroup?: string | null;
    mappedRole?: string | null;
  }> | null;
}

/**
Parameters passed to the custom role resolver callback.
*/
export interface OidcRoleResolverParameters {
  /**
  Claims extracted from the OIDC token / userinfo endpoint.
  */
  claims: OidcUserClaims;
  /**
  Existing user document found in Payload CMS, or undefined if new.
  */
  existingUser?: Record<string, unknown>;
  /**
  The active Payload instance.
  */
  payload: Payload;
  /**
  The incoming Payload request.
  */
  req: PayloadRequest;
}

/**
Universal role mapping configuration supporting any RBAC schema.

@typeParam TRole - Expected role type identifier (e.g. string or union of roles).
*/
export interface OidcRoleMappingConfig<TRole = string> {
  /**
  The claim key in the OIDC claims object containing role/group names.
  Commonly `'groups'`, `'roles'`, or `'realm_access.roles'`.
  
  @defaultValue `'groups'`
  */
  claim?: string;

  /**
  Field name in the Payload user collection where the role is saved.
  Can be a single value (`'role'`) or an array (`'roles'`).
  
  @defaultValue `'role'`
  */
  userField?: string;

  /**
  Optional fallback role assigned when no groups match or none are provided.
  When omitted and an explicit `map` is active, unmapped users (both new and existing)
  are rejected (fail-closed) so revoked IdP privileges are never retained.
  When no `map` is configured, existing users preserve their current role.
  */
  defaultRole?: TRole;

  /**
  Dictionary mapping external OIDC group names to internal application roles.
  Example: `{ 'sso-admins': 'admin', 'sso-operators': 'operator' }`.
  */
  map?: Record<string, TRole>;

  /**
  Custom asynchronous or synchronous role resolver.
  Provides complete freedom to return any fields or complex RBAC structures.
  
  @param parameters - Resolver parameters including claims, user document, and Payload instance.
  @returns Object containing fields to merge into the user (e.g. `{ role: 'admin' }`).
  */
  resolveUserRoles?: (
    parameters: OidcRoleResolverParameters,
  ) => Promise<Record<string, unknown>> | Record<string, unknown>;
}

/**
UI and aesthetic customization options for the OIDC login button.
*/
export interface OidcUiOptions {
  /**
  Where to inject the button in the Payload CMS Admin panel.
  - `'manual'`: The plugin does NOT mutate `admin.components`. You import `OIDC_LOGIN_BUTTON` wherever you want.
  - `'beforeLogin'`: Safely appends the button to `admin.components.beforeLogin`.
  - `'afterLogin'`: Safely appends the button to `admin.components.afterLogin`.
  
  @defaultValue `'manual'`
  */
  injection?: "manual" | "beforeLogin" | "afterLogin";

  /**
  Localized button label dictionary.
  
  @defaultValue `{ pt: 'Login com SSO', en: 'Login with SSO' }`
  */
  buttonLabel?: string | Record<string, string>;

  /**
  Whether to display a visual divider ("or" / "ou") between SSO and local auth.
  
  @defaultValue `true`
  */
  showDivider?: boolean;

  /**
  Localized divider text.
  
  @defaultValue `{ pt: 'ou', en: 'or' }`
  */
  dividerText?: string | Record<string, string>;

  /**
  Visual icon to display in the button.
  - `'lock'`: Payload CMS native padlock icon
  - `'user'`: Payload CMS native user/people icon
  - `'key'`: Lucide cryptographic key / passkey
  - `'shield'`: Lucide verified security shield
  - `'fingerprint'`: Lucide biometric fingerprint
  
  @defaultValue `'lock'`
  */
  providerIcon?: "lock" | "user" | "key" | "shield" | "fingerprint";

  /**
  Official Payload button style variant.

  @defaultValue `'secondary'`
  */
  buttonStyle?: "secondary" | "primary" | "subtle" | "transparent" | "none" | "pill";

  /**
  Official Payload button size.

  @defaultValue `'large'`
  */
  buttonSize?: "large" | "medium" | "small";

  /**
  Custom authorization endpoint URL (defaults to `${routes.api}/sso/authorize`).
  */
  authorizeUrl?: string;

  /**
  Optional custom CSS class name applied to the button container.
  */
  className?: string;

  /**
  Optional inline CSS styles applied to the button container.
  */
  style?: Record<string, string | number>;

  /**
  Custom React component path for the Payload importMap.
  When provided, overrides the default login button completely.
  */
  CustomButton?: string;
}

/**
Parameters passed to {@link OidcPluginOptions.mapUserClaims}.
*/
export interface OidcUserClaimsMapperParameters {
  /**
  Verified OIDC user claims.
  */
  claims: OidcUserClaims;
  /**
  Existing Payload user document when linking/updating, or `undefined` when creating a new user.
  */
  existingUser?: Record<string, unknown>;
  /**
  Active Payload CMS instance.
  */
  payload: Payload;
  /**
  Incoming Payload request.
  */
  req: PayloadRequest;
}

/**
Options for configuring the Universal OIDC Plugin for Payload CMS.

@typeParam TRole - The role type used for RBAC mapping.
*/
export interface OidcPluginOptions<TRole = string> {
  /**
  Whether the OIDC plugin is enabled.
  
  @defaultValue `true`
  */
  enabled?: boolean;

  /**
  OIDC Issuer base URL (e.g. `https://id.example.com`).
  The plugin will automatically query `/.well-known/openid-configuration`.
  Required if the plugin is enabled.
  */
  issuer?: string;

  /**
  OAuth2 / OIDC client identifier registered in the identity provider.
  Required if the plugin is enabled.
  */
  clientId?: string;

  /**
  OAuth2 / OIDC client secret.
  Optional if the provider is configured as a public client using PKCE.
  */
  clientSecret?: string;

  /**
  Requested OAuth2 scopes.
  
  @defaultValue `['openid', 'profile', 'email', 'groups']`
  */
  scopes?: string[];

  /**
  Custom redirect URI.
  If omitted, defaults to `${serverURL}/api/sso/callback`.
  */
  redirectUri?: string;

  /**
  Slug of the user authentication collection in Payload CMS.
  
  @defaultValue `'users'`
  */
  userCollectionSlug?: string;

  /**
  Whether to automatically provision a new user on first successful SSO login.
  If false, only pre-existing users can log in via SSO.
  
  @defaultValue `false`
  */
  autoCreateUser?: boolean;

  /**
  Optional dedicated secret used to sign and verify OIDC `state` tokens via HMAC-SHA512.
  When omitted, a domain-separated 512-bit key is derived automatically from `payload.secret`
  using HKDF-SHA512. Must be non-empty when provided.
  */
  stateSigningSecret?: string;

  /**
  Optional allowlist of asymmetric JWS algorithms accepted when verifying `id_token`
  signatures against the provider's JWKS. Defaults to classical RSA/ECDSA/EdDSA
  and post-quantum NIST FIPS 204 ML-DSA (`ML-DSA-44`, `ML-DSA-65`, `ML-DSA-87`, RFC 9964;
  requires Node.js `>= 24.7.0` with OpenSSL 3.5+).

  Use this option to restrict accepted algorithms (for example, PQC-only `["ML-DSA-65", "ML-DSA-87"]`
  or hybrid migration `["ES256", "ML-DSA-65"]`) or opt into future asymmetric JWS algorithms
  supported by `jose`. `"none"` and symmetric (`HS*`) algorithms are always rejected.

  @defaultValue {@link DEFAULT_ALLOWED_ASYMMETRIC_ALGORITHMS}
  */
  allowedAlgorithms?: string[];

  /**
  Optional whitelist of allowed email domains (e.g. `['example.com']`).
  If specified, users with unlisted email domains will be rejected.
  */
  allowedEmailDomains?: string[];

  /**
  Whether linking an incoming OIDC identity to an existing local user by email
  requires `claims.email_verified === true`. Disable only for trusted enterprise
  IdPs (such as Microsoft Entra ID or ADFS) that omit the `email_verified` claim.

  @defaultValue `true`
  */
  requireVerifiedEmail?: boolean;

  /**
  Optional callback returning additional fields to merge into the user document
  when auto-provisioning or syncing an OIDC user (e.g. required custom fields
  like `department` or `firstName`).
  */
  mapUserClaims?: (
    parameters: OidcUserClaimsMapperParameters,
  ) => Promise<Record<string, unknown> | undefined> | Record<string, unknown> | undefined;

  /**
  UI configuration and aesthetic options for the login button.
  */
  ui?: OidcUiOptions;

  /**
  Whether to register and honor the admin settings Global (`sso-settings`) in the CMS.
  
  @defaultValue `false`
  */
  enableAdminSettingsGlobal?: boolean;

  /**
  Admin navigation group name for the `sso-settings` Global.
  
  @defaultValue `'Administration'`
  */
  adminGroup?: string | Record<string, string>;

  /**
  Optional access control overrides for the `sso-settings` Global.
  Defaults to users holding the `"admin"` role in `roleMapping.userField` (or `role` / `roles`).
  */
  settingsAccess?: {
    read?: Access;
    update?: Access;
  };

  /**
  Role mapping configuration for RBAC synchronization.
  */
  roleMapping?: OidcRoleMappingConfig<TRole>;
}

/**
Validated OIDC options guaranteed to contain active provider credentials.
*/
export interface SanitizedOidcPluginOptions<TRole = string> extends OidcPluginOptions<TRole> {
  issuer: string;
  clientId: string;
}
