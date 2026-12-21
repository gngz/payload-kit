import type { PayloadRequest } from "payload";

/**
Supported HMAC digest algorithms for RFC 6238 TOTP generation.
*/
export type TotpAlgorithm = "SHA1" | "SHA256" | "SHA512";

/**
Supported number of digits for generated TOTP codes.
*/
export type TotpDigits = 6 | 8;

/**
Minimal user document shape accessed by the TOTP plugin.
*/
export interface TotpUserDocument {
  id: string | number;
  email: string;
  _verified?: boolean | null;
  authProvider?: string | null;
  totpEnabled?: boolean | null;
  totpSecret?: string | null;
  totpBackupCodes?: string[] | null;
  totpLastUsedCounter?: number | null;
  totpVerifiedAt?: string | null;
  totpFailedAttempts?: number | null;
  totpChallengeNonce?: string | null;
  sessions?: Array<{ id?: string; [key: string]: unknown }> | null;
  [key: string]: unknown;
}

/**
Configuration options for {@link totpPlugin}.
*/
export interface TotpPluginOptions {
  /**
  Explicitly enable or disable the plugin without removing it from `payload.config.ts`.
  @default true
  */
  enabled?: boolean;
  /**
  Target Payload auth collection slug to extend with TOTP fields.
  @default "users"
  */
  userCollectionSlug?: string;
  /**
  Issuer name embedded in `otpauth://` URIs and displayed by authenticator apps.
  @default "Payload CMS"
  */
  issuer?: string;
  /**
  TOTP time step in seconds.
  @default 30
  */
  period?: number;
  /**
  Number of digits in generated TOTP codes (`6` or `8`).
  @default 6
  */
  digits?: TotpDigits;
  /**
  HMAC algorithm used to derive TOTP codes.
  @default "SHA1"
  */
  algorithm?: TotpAlgorithm;
  /**
  Number of adjacent time steps tolerated in either direction during verification.
  @default 1
  */
  window?: number;
  /**
  Number of single-use backup codes generated upon enrollment or regeneration.
  Set to `0` to disable backup codes.
  @default 8
  */
  backupCodeCount?: number;
  /**
  Require TOTP for all users (or selectively via a predicate).
  Users without TOTP enabled receive `{ requiresSetup: true }` during login.
  @default false
  */
  enforce?: boolean | ((user: TotpUserDocument, request: PayloadRequest) => boolean);
  /**
  Dedicated secret used to derive the AES-256-GCM key for encrypting stored TOTP secrets.
  When omitted, derives a domain-separated key from `payload.secret` via HKDF-SHA512.
  */
  encryptionSecret?: string;
  /**
  Dedicated secret used to sign pending MFA challenge and setup cookies.
  When omitted, derives a domain-separated key from `payload.secret` via HKDF-SHA512.
  */
  tokenSigningSecret?: string;
  /**
  Lifetime of the pending MFA login cookie in seconds.
  @default 300
  */
  pendingTokenTtlSeconds?: number;
  /**
  Lifetime of the pending TOTP setup cookie in seconds.
  @default 600
  */
  setupTokenTtlSeconds?: number;
  /**
  Maximum failed verification attempts allowed per pending MFA challenge before invalidation.
  @default 5
  */
  maxPendingAttempts?: number;
  /**
  API path prefix for TOTP endpoints (relative to Payload `routes.api`).
  @default "/totp"
  */
  endpointPrefix?: string;
}

/**
Normalized, validated internal plugin options.
*/
export interface ResolvedTotpPluginOptions {
  enabled: boolean;
  userCollectionSlug: string;
  issuer: string;
  period: number;
  digits: TotpDigits;
  algorithm: TotpAlgorithm;
  window: number;
  backupCodeCount: number;
  enforce: boolean | ((user: TotpUserDocument, request: PayloadRequest) => boolean);
  encryptionSecret?: string;
  tokenSigningSecret?: string;
  pendingTokenTtlSeconds: number;
  setupTokenTtlSeconds: number;
  maxPendingAttempts: number;
  endpointPrefix: string;
}

/**
Options controlling TOTP code generation and verification.
*/
export interface TotpCodeOptions {
  /**
  Time step in seconds.
  @default 30
  */
  period?: number;
  /**
  Number of digits (`6` or `8`).
  @default 6
  */
  digits?: TotpDigits;
  /**
  HMAC digest algorithm.
  @default "SHA1"
  */
  algorithm?: TotpAlgorithm;
  /**
  Unix timestamp in milliseconds. Defaults to `Date.now()`.
  */
  timestamp?: number;
}

/**
Options for verifying a TOTP code against a Base32 secret.
*/
export interface VerifyTotpOptions extends TotpCodeOptions {
  /**
  Number of time steps before and after the current step to accept.
  @default 1
  */
  window?: number;
  /**
  Last accepted TOTP time-step counter for anti-replay enforcement.
  Any matching counter less than or equal to this value is rejected.
  */
  lastUsedCounter?: number | null;
}

/**
Result of verifying a TOTP code.
*/
export type TotpVerificationResult =
  | {
      valid: true;
      /**
      Time-step counter that matched the submitted code. Persist this as `totpLastUsedCounter`.
      */
      counter: number;
      /**
      Offset in time steps relative to the current counter (`0` = current window).
      */
      delta: number;
    }
  | {
      valid: false;
    };

/**
Signed payload embedded inside the pending MFA login cookie.
*/
export interface PendingMfaPayload {
  userId: string;
  collection: string;
  purpose: "login" | "setup";
  nonce: string;
  exp: number;
  returnTo?: string;
}

/**
Signed payload embedded inside the pending TOTP setup cookie.
*/
export interface PendingSetupPayload {
  userId: string;
  collection: string;
  encryptedSecret: string;
  exp: number;
}
