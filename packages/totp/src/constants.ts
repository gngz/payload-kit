/**
Default auth collection slug extended by the TOTP plugin.
*/
export const DEFAULT_AUTH_COLLECTION_SLUG = "users";

/**
Default issuer label shown in authenticator apps.
*/
export const DEFAULT_TOTP_ISSUER = "Payload CMS";

/**
Default TOTP time step in seconds (RFC 6238).
*/
export const DEFAULT_TOTP_PERIOD = 30;

/**
Default number of TOTP digits (RFC 6238).
*/
export const DEFAULT_TOTP_DIGITS = 6;

/**
Default verification window in time steps (`+/- 1` step).
*/
export const DEFAULT_TOTP_WINDOW = 1;

/**
Default number of single-use backup codes generated on enrollment.
*/
export const DEFAULT_BACKUP_CODE_COUNT = 8;

/**
Default shared secret byte length (20 bytes / 160 bits).
*/
export const DEFAULT_SECRET_BYTE_LENGTH = 20;

/**
Minimum allowed shared secret byte length (16 bytes / 128 bits).
*/
export const MIN_SECRET_BYTE_LENGTH = 16;

/**
Lifetime of the verified TOTP session cookie in seconds (2 hours).
*/
export const VERIFIED_TOKEN_TTL_SECONDS = 7200;

/**
Lifetime of the pending TOTP setup cookie in seconds (10 minutes).
*/
export const SETUP_TOKEN_TTL_SECONDS = 600;

/**
Maximum consecutive failed verification attempts before lockout.
*/
export const MAX_FAILED_ATTEMPTS = 5;

/**
Milliseconds per second.
*/
export const MS_PER_SECOND = 1000;

/**
Cookie name storing the signed TOTP verification proof for the active session.
*/
export const COOKIE_VERIFIED_MFA_NAME = "__totp_verified";

/**
Cookie name storing the encrypted pending TOTP secret before confirmation.
*/
export const COOKIE_PENDING_SETUP_NAME = "__totp_setup";

/**
API path prefix for TOTP endpoints relative to Payload `routes.api`.
*/
export const TOTP_ENDPOINT_PREFIX = "/totp";

/**
Admin UI route for the post-login TOTP verification screen.
*/
export const DEFAULT_VERIFY_ROUTE = "/totp-verify";

/**
Admin UI route for enforced TOTP setup.
*/
export const DEFAULT_SETUP_ROUTE = "/totp-setup";

/**
Import map path for the Admin Server Component guard {@link TotpGuardServer}.
*/
export const TOTP_GUARD_COMPONENT = "@payload-kit/totp/rsc#TotpGuardServer";

/**
Import map path for the `/admin/totp-verify` Server Component view.
*/
export const TOTP_VERIFY_VIEW = "@payload-kit/totp/rsc#TotpVerifyView";

/**
Import map path for the `/admin/totp-setup` Server Component view.
*/
export const TOTP_SETUP_VIEW = "@payload-kit/totp/rsc#TotpSetupView";

/**
Import map path for the account management Client Component field.
*/
export const TOTP_ACCOUNT_FIELD = "@payload-kit/totp/client#TotpAccountField";

/**
Standard HTTP status codes returned by TOTP endpoints.
*/
export const HTTP_STATUS = {
  OK: 200,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
} as const;

/**
User collection field names managed by `@payload-kit/totp`.
*/
export const TOTP_FIELDS = {
  enabled: "totpEnabled",
  secret: "totpSecret",
  backupCodes: "totpBackupCodes",
  lastUsedCounter: "totpLastUsedCounter",
  verifiedAt: "totpVerifiedAt",
  failedAttempts: "totpFailedAttempts",
  accountUi: "totpAccountManagement",
} as const;
