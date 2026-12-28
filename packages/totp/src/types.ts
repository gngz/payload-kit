import type { PayloadRequest } from "payload";

/**
Minimal user document shape accessed by `@payload-kit/totp`.
*/
export interface TotpUserDocument {
  id: string | number;
  email: string;
  authProvider?: string | null;
  totpEnabled?: boolean | null;
  totpSecret?: string | null;
  totpBackupCodes?: string[] | null;
  totpLastUsedCounter?: number | null;
  totpVerifiedAt?: string | null;
  totpFailedAttempts?: number | null;
  [key: string]: unknown;
}

/**
Configuration options for {@link totpPlugin}.
*/
export interface TotpPluginOptions {
  /**
  Enable or disable the plugin. Default: `true`.
  */
  enabled?: boolean;
  /**
  Target Payload auth collection slug. Default: `"users"`.
  */
  userCollectionSlug?: string;
  /**
  Issuer label displayed in authenticator apps. Default: `"Payload CMS"`.
  */
  issuer?: string;
  /**
  Number of single-use backup codes generated (`0` disables). Default: `8`.
  */
  backupCodeCount?: number;
  /**
  Require TOTP for all users or selectively via a predicate. Default: `false`.
  */
  enforce?: boolean | ((user: TotpUserDocument, request?: PayloadRequest) => boolean);
  /**
  Skip TOTP for users authenticated via `@payload-kit/oidc`. Default: `true`.
  */
  skipForOidc?: boolean;
  /**
  Auto-register Admin guard, verify/setup views, and account field. Default: `true`.
  */
  adminUi?: boolean;
}

/**
Normalized internal plugin options.
*/
export interface ResolvedTotpPluginOptions {
  enabled: boolean;
  userCollectionSlug: string;
  issuer: string;
  backupCodeCount: number;
  enforce: boolean | ((user: TotpUserDocument, request?: PayloadRequest) => boolean);
  skipForOidc: boolean;
  adminUi: boolean;
}

/**
Options controlling TOTP/HOTP code generation.
*/
export interface TotpCodeOptions {
  /**
  Time step in seconds (default: `30`).
  */
  period?: number;
  /**
  Number of digits in generated codes (`6` or `8`).
  */
  digits?: 6 | 8;
  /**
  HMAC digest algorithm (default: `"SHA1"`).
  */
  algorithm?: "SHA1" | "SHA256" | "SHA512";
  /**
  Unix timestamp in milliseconds (default: `Date.now()`).
  */
  timestamp?: number;
}

/**
Options for verifying a user-submitted TOTP code.
*/
export interface VerifyTotpOptions extends TotpCodeOptions {
  /**
  Accepted clock-skew steps in either direction (default: `1`).
  */
  window?: number;
  /**
  Last accepted time-step counter for anti-replay protection.
  */
  lastUsedCounter?: number | null;
}

/**
Result returned by {@link verifyTotpCode}.
*/
export type TotpVerificationResult =
  { valid: true; counter: number; delta: number } | { valid: false };

/**
Signed payload stored in the `__totp_verified` `HttpOnly` cookie.
*/
export interface VerifiedTotpPayload {
  userId: string;
  collection: string;
  sid?: string;
  exp: number;
}

/**
Signed payload stored in the `__totp_setup` `HttpOnly` cookie prior to confirmation.
*/
export interface PendingSetupPayload {
  userId: string;
  collection: string;
  encryptedSecret: string;
  exp: number;
}
