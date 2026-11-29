/**
Standard OIDC scopes requested by default.
*/
export const DEFAULT_SCOPES: string[] = ["openid", "profile", "email", "groups"];

/**
Default auth collection slug.
*/
export const DEFAULT_AUTH_COLLECTION_SLUG = "users";

/**
Endpoint path for authorization within Payload config.endpoints (relative to routes.api).
*/
export const ENDPOINT_AUTHORIZE_PATH = "/sso/authorize";

/**
Endpoint path for callback within Payload config.endpoints (relative to routes.api).
*/
export const ENDPOINT_CALLBACK_PATH = "/sso/callback";

/**
Public authorization URL called by the browser.
*/
export const DEFAULT_AUTHORIZE_PATH = "/api/sso/authorize";

/**
Public callback URL registered with the OIDC identity provider.
*/
export const DEFAULT_CALLBACK_PATH = "/api/sso/callback";

/**
Cookie name used to persist the cryptographic state parameter during the OAuth flow.
*/
export const COOKIE_STATE_NAME = "__sso_state";

/**
Cookie name used to persist the PKCE code_verifier during the OAuth flow.
*/
export const COOKIE_VERIFIER_NAME = "__sso_verifier";

/**
Cookie name used to persist the OIDC nonce parameter during the OAuth flow.
*/
export const COOKIE_NONCE_NAME = "__sso_nonce";

/**
Cookie name used to remember the post-login destination URL.
*/
export const COOKIE_RETURN_TO_NAME = "__sso_return_to";

/**
Default cookie expiration time in milliseconds (10 minutes).
*/
export const SSO_COOKIE_MAX_AGE_MS = 10 * 60 * 1000;

/**
Default timeout in milliseconds for outbound OIDC HTTP requests (10 seconds).
*/
export const DEFAULT_FETCH_TIMEOUT_MS = 10_000;

/**
Allowable clock skew in seconds for OIDC token timestamp validation (60 seconds).
*/
export const TOKEN_CLOCK_SKEW_SECONDS = 60;

/**
Slug for the optional admin settings global.
*/
export const SSO_SETTINGS_GLOBAL_SLUG = "sso-settings";

/**
Canonical import map path for the official OIDC login button server wrapper component.
*/
export const OIDC_LOGIN_BUTTON = "@payload-kit/oidc/rsc#OidcLoginButtonServer";

/**
Canonical import map path for the client-only OIDC login button component.
*/
export const OIDC_LOGIN_BUTTON_CLIENT = "@payload-kit/oidc/client#OidcLoginButton";

/**
Localized error messages for known OAuth/OIDC error codes shown on the login screen.
Serves as the single source of truth for {@link KNOWN_SSO_ERROR_CODES}.
*/
export const SSO_ERROR_MESSAGES: Record<string, { en: string; pt: string }> = {
  sso_disabled: {
    pt: "O início de sessão SSO encontra-se desativado.",
    en: "SSO login is currently disabled.",
  },
  sso_missing_code_or_state: {
    pt: "Parâmetros de autenticação SSO em falta. Tente novamente.",
    en: "Missing SSO authentication parameters. Please try again.",
  },
  sso_invalid_state: {
    pt: "A sessão de autenticação SSO expirou ou é inválida. Tente novamente.",
    en: "The SSO authentication session expired or is invalid. Please try again.",
  },
  sso_missing_verifier: {
    pt: "Falha na validação de segurança PKCE. Tente novamente.",
    en: "PKCE security verification failed. Please try again.",
  },
  sso_invalid_nonce: {
    pt: "Falha na validação de segurança (nonce) do token SSO.",
    en: "SSO token nonce security verification failed.",
  },
  sso_invalid_token: {
    pt: "O token de autenticação SSO é inválido ou não pôde ser verificado.",
    en: "The SSO authentication token is invalid or could not be verified.",
  },
  sso_token_expired: {
    pt: "O token de autenticação SSO expirou. Tente novamente.",
    en: "The SSO authentication token has expired. Please try again.",
  },
  sso_token_not_active: {
    pt: "O token de autenticação SSO ainda não é válido. Verifique a hora do sistema.",
    en: "The SSO authentication token is not yet active. Please check system clock.",
  },
  sso_issuer_mismatch: {
    pt: "O emissor do token SSO é inválido ou não corresponde ao configurado.",
    en: "The SSO token issuer is invalid or does not match configuration.",
  },
  sso_audience_mismatch: {
    pt: "O destinatário do token SSO é inválido.",
    en: "The SSO token audience is invalid.",
  },
  sso_subject_mismatch: {
    pt: "O identificador do utilizador SSO é inconsistente entre tokens.",
    en: "The SSO user subject identifier is inconsistent across tokens.",
  },
  sso_domain_not_allowed: {
    pt: "O domínio do seu email não tem permissão para aceder.",
    en: "Your email domain is not authorized to access this system.",
  },
  sso_unverified_email: {
    pt: "O email da conta SSO não está verificado. A associação foi bloqueada por segurança.",
    en: "The SSO account email is not verified. Account linking blocked for security.",
  },
  sso_user_not_authorized: {
    pt: "A sua conta não tem autorização para aceder a este sistema.",
    en: "Your account is not authorized to access this system.",
  },
  sso_account_locked: {
    pt: "A sua conta encontra-se temporariamente bloqueada. Tente novamente mais tarde.",
    en: "Your account is temporarily locked. Please try again later.",
  },
  sso_authorize_failed: {
    pt: "Não foi possível iniciar a sessão com o fornecedor SSO.",
    en: "Could not initiate authentication with the SSO provider.",
  },
  sso_callback_failed: {
    pt: "Falha ao processar o início de sessão SSO.",
    en: "Failed to process SSO sign-in.",
  },
  sso_provider_error: {
    pt: "O fornecedor de identidade devolveu um erro durante a autenticação.",
    en: "The identity provider returned an error during authentication.",
  },
  access_denied: {
    pt: "Acesso recusado pelo fornecedor de identidade.",
    en: "Access was denied by the identity provider.",
  },
};

/**
Known SSO error codes safe to forward to the login screen.
*/
export const KNOWN_SSO_ERROR_CODES = new Set<string>(Object.keys(SSO_ERROR_MESSAGES));
