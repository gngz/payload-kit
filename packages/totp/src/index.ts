export { extendUserCollection } from "./collection";
export {
  COOKIE_PENDING_MFA_NAME,
  COOKIE_PENDING_SETUP_NAME,
  DEFAULT_AUTH_COLLECTION_SLUG,
  DEFAULT_BACKUP_CODE_COUNT,
  DEFAULT_ENDPOINT_PREFIX,
  DEFAULT_MAX_PENDING_ATTEMPTS,
  DEFAULT_PENDING_TOKEN_TTL_SECONDS,
  DEFAULT_SECRET_BYTE_LENGTH,
  DEFAULT_SETUP_TOKEN_TTL_SECONDS,
  DEFAULT_TOTP_ALGORITHM,
  DEFAULT_TOTP_DIGITS,
  DEFAULT_TOTP_ISSUER,
  DEFAULT_TOTP_PERIOD,
  DEFAULT_TOTP_WINDOW,
  HTTP_STATUS,
  MIN_SECRET_BYTE_LENGTH,
  MS_PER_SECOND,
  TOTP_FIELDS,
} from "./constants";
export { base32Decode, base32Encode } from "./lib/base32";
export {
  decryptTotpSecret,
  encryptTotpSecret,
  generateBackupCodes,
  generateChallengeNonce,
  hashBackupCode,
  isConstantTimeEqual,
  isSafeReturnToUrl,
  normalizeBackupCode,
  parseCookieHeader,
  resolveOptionalKeyMaterial,
  serializeCookie,
  signPendingToken,
  verifyAndConsumeBackupCode,
  verifyPendingToken,
} from "./lib/crypto";
export {
  buildOtpauthUri,
  generateHotpCode,
  generateTotpCode,
  generateTotpSecret,
  getTotpCounter,
  verifyTotpCode,
} from "./lib/totp";
export { resolveTotpPluginOptions, totpPlugin } from "./plugin";
export type {
  PendingMfaPayload,
  PendingSetupPayload,
  ResolvedTotpPluginOptions,
  TotpAlgorithm,
  TotpCodeOptions,
  TotpDigits,
  TotpPluginOptions,
  TotpUserDocument,
  TotpVerificationResult,
  VerifyTotpOptions,
} from "./types";
