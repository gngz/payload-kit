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
Default HMAC algorithm for TOTP generation (RFC 6238).
*/
export const DEFAULT_TOTP_ALGORITHM = "SHA1" as const;

/**
Default verification window in time steps (+/- 1 step = +/- 30 seconds).
*/
export const DEFAULT_TOTP_WINDOW = 1;

/**
Default number of single-use backup codes generated on enrollment.
*/
export const DEFAULT_BACKUP_CODE_COUNT = 8;

/**
Default secret byte length (20 bytes = 160 bits, RFC 4226 recommendation).
*/
export const DEFAULT_SECRET_BYTE_LENGTH = 20;

/**
Default pending MFA challenge cookie lifetime in seconds (5 minutes).
*/
export const DEFAULT_PENDING_TOKEN_TTL_SECONDS = 300;

/**
Default pending setup cookie lifetime in seconds (10 minutes).
*/
export const DEFAULT_SETUP_TOKEN_TTL_SECONDS = 600;

/**
Default maximum verification attempts allowed per pending MFA challenge.
*/
export const DEFAULT_MAX_PENDING_ATTEMPTS = 5;

/**
Cookie name storing the signed pending MFA login challenge.
*/
export const COOKIE_PENDING_MFA_NAME = "__totp_pending";

/**
Cookie name storing the encrypted pending TOTP setup secret prior to confirmation.
*/
export const COOKIE_PENDING_SETUP_NAME = "__totp_setup";

/**
Default endpoint prefix relative to Payload's API route.
*/
export const DEFAULT_ENDPOINT_PREFIX = "/totp";

/**
Milliseconds in one second.
*/
export const MS_PER_SECOND = 1000;

/**
Default Payload JWT token expiration in seconds (2 hours) when not specified on the collection.
*/
export const DEFAULT_PAYLOAD_TOKEN_EXPIRATION_SECONDS = 7200;

/**
Minimum allowed byte length for generated TOTP shared secrets (128 bits).
*/
export const MIN_SECRET_BYTE_LENGTH = 16;

/**
Standard HTTP status codes used by TOTP endpoints.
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
  challengeNonce: "totpChallengeNonce",
} as const;
