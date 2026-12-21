export { extendUserCollection } from "./collection";
export {
  COOKIE_PENDING_SETUP_NAME,
  COOKIE_VERIFIED_MFA_NAME,
  DEFAULT_AUTH_COLLECTION_SLUG,
  DEFAULT_BACKUP_CODE_COUNT,
  DEFAULT_SECRET_BYTE_LENGTH,
  DEFAULT_SETUP_ROUTE,
  DEFAULT_TOTP_DIGITS,
  DEFAULT_TOTP_ISSUER,
  DEFAULT_TOTP_PERIOD,
  DEFAULT_TOTP_WINDOW,
  DEFAULT_VERIFY_ROUTE,
  HTTP_STATUS,
  MAX_FAILED_ATTEMPTS,
  MIN_SECRET_BYTE_LENGTH,
  MS_PER_SECOND,
  SETUP_TOKEN_TTL_SECONDS,
  TOTP_ACCOUNT_FIELD,
  TOTP_ENDPOINT_PREFIX,
  TOTP_FIELDS,
  TOTP_GUARD_COMPONENT,
  TOTP_SETUP_VIEW,
  TOTP_VERIFY_VIEW,
  VERIFIED_TOKEN_TTL_SECONDS,
} from "./constants";
export { isRequestTotpVerified, resolveTotpCookieName } from "./endpoints";
export {
  decryptTotpSecret,
  encryptTotpSecret,
  generateBackupCodes,
  hashBackupCode,
  isConstantTimeEqual,
  serializeCookie,
  signToken,
  verifyAndConsumeBackupCode,
  verifyToken,
} from "./lib/crypto";
export {
  base32Decode,
  base32Encode,
  buildOtpauthUri,
  generateHotpCode,
  generateTotpCode,
  generateTotpSecret,
  getTotpCounter,
  verifyTotpCode,
} from "./lib/totp";
export { getActiveTotpOptions, resolveTotpPluginOptions, totpPlugin } from "./plugin";
export type {
  PendingSetupPayload,
  ResolvedTotpPluginOptions,
  TotpCodeOptions,
  TotpPluginOptions,
  TotpUserDocument,
  TotpVerificationResult,
  VerifiedTotpPayload,
  VerifyTotpOptions,
} from "./types";
