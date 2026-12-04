/**
Universal OpenID Connect (OIDC) & SSO Plugin for Payload CMS.

@packageDocumentation
*/

export {
  DEFAULT_AUTH_COLLECTION_SLUG,
  DEFAULT_AUTHORIZE_PATH,
  DEFAULT_CALLBACK_PATH,
  DEFAULT_SCOPES,
  ENDPOINT_AUTHORIZE_PATH,
  ENDPOINT_CALLBACK_PATH,
  OIDC_LOGIN_BUTTON,
  OIDC_LOGIN_BUTTON_CLIENT,
  SSO_SETTINGS_GLOBAL_SLUG,
} from "./constants";
export { generatePkcePair, generateRandomString, isValidState, signState } from "./lib/crypto";
export { clearDiscoveryCache, getOidcDiscovery } from "./lib/discovery";
export { getNestedProperty, resolveUserRoleData } from "./lib/role-resolver";
export { readSsoSettingsGlobal, resolveSsoRuntimeSettings } from "./lib/settings";
export {
  clearJwksCache,
  DEFAULT_ALLOWED_ASYMMETRIC_ALGORITHMS,
  exchangeCodeForTokens,
  type IdTokenVerificationOptions,
  OidcTokenError,
  resolveAllowedAlgorithms,
  resolveUserClaims,
  type ResolveUserClaimsParameters,
  type ResolveUserClaimsResult,
  type VerifiedIdTokenMetadata,
  verifyIdToken,
  type VerifyIdTokenParameters,
  type VerifyIdTokenResult,
} from "./lib/token";
export { isSafeReturnToUrl, sanitizeReturnToUrl } from "./lib/url";
export { oidcPlugin } from "./plugin";
export type {
  OidcDiscoveryDocument,
  OidcPluginOptions,
  OidcRoleMappingConfig,
  OidcRoleResolverParameters,
  OidcUiOptions,
  OidcUserClaims,
  OidcUserClaimsMapperParameters,
  SsoSettingsDocument,
} from "./types";
