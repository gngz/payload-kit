import crypto from "node:crypto";

import {
  DEFAULT_SECRET_BYTE_LENGTH,
  DEFAULT_TOTP_ALGORITHM,
  DEFAULT_TOTP_DIGITS,
  DEFAULT_TOTP_PERIOD,
  DEFAULT_TOTP_WINDOW,
  MIN_SECRET_BYTE_LENGTH,
  MS_PER_SECOND,
} from "../constants";
import type {
  TotpAlgorithm,
  TotpCodeOptions,
  TotpDigits,
  TotpVerificationResult,
  VerifyTotpOptions,
} from "../types";
import { base32Decode, base32Encode } from "./base32";

const HOTP_COUNTER_BYTES = 8;
const HOTP_OFFSET_MASK = 0x0f;
const HOTP_MSB_MASK = 0x7f;
const BYTE_MASK = 0xff;
const SHIFT_BYTE_3 = 24;
const SHIFT_BYTE_2 = 16;
const SHIFT_BYTE_1 = 8;
const DECIMAL_RADIX = 10;

const ALGORITHM_MAP: Record<TotpAlgorithm, string> = {
  SHA1: "sha1",
  SHA256: "sha256",
  SHA512: "sha512",
};

/**
Generates a cryptographically secure Base32-encoded TOTP shared secret.

@param byteLength - Number of random bytes to generate (default: 20 bytes / 160 bits).
@returns Uppercase RFC 4648 Base32 secret string without padding.
*/
export function generateTotpSecret(byteLength = DEFAULT_SECRET_BYTE_LENGTH): string {
  if (!Number.isSafeInteger(byteLength) || byteLength < MIN_SECRET_BYTE_LENGTH) {
    throw new Error(`TOTP secret byteLength must be an integer >= ${MIN_SECRET_BYTE_LENGTH}.`);
  }

  return base32Encode(crypto.randomBytes(byteLength));
}

/**
Computes an RFC 4226 HOTP code for a specific integer counter.

@param secret - Base32-encoded shared secret.
@param counter - Non-negative integer counter value.
@param options - Digest algorithm and digit count options.
@returns Zero-padded numeric OTP string.
*/
export function generateHotpCode(
  secret: string,
  counter: number,
  options: { algorithm?: TotpAlgorithm; digits?: TotpDigits } = {},
): string {
  if (!Number.isSafeInteger(counter) || counter < 0) {
    throw new Error("HOTP counter must be a non-negative safe integer.");
  }

  const algorithm = options.algorithm ?? DEFAULT_TOTP_ALGORITHM;
  const digits = options.digits ?? DEFAULT_TOTP_DIGITS;

  const key = base32Decode(secret);
  if (key.length === 0) {
    throw new Error("TOTP secret must not be empty.");
  }

  const counterBuffer = Buffer.alloc(HOTP_COUNTER_BYTES);
  counterBuffer.writeBigUInt64BE(BigInt(counter), 0);

  const digest = crypto.createHmac(ALGORITHM_MAP[algorithm], key).update(counterBuffer).digest();
  const offset = (digest.at(-1) ?? 0) & HOTP_OFFSET_MASK;

  const binary =
    (((digest[offset] ?? 0) & HOTP_MSB_MASK) << SHIFT_BYTE_3) |
    (((digest[offset + 1] ?? 0) & BYTE_MASK) << SHIFT_BYTE_2) |
    (((digest[offset + 2] ?? 0) & BYTE_MASK) << SHIFT_BYTE_1) |
    ((digest[offset + 3] ?? 0) & BYTE_MASK);

  const modulo = DECIMAL_RADIX ** digits;
  return String(binary % modulo).padStart(digits, "0");
}

/**
Computes the TOTP time-step counter for a given Unix timestamp in milliseconds.

@param timestamp - Unix timestamp in milliseconds (default: `Date.now()`).
@param period - Time step in seconds (default: `30`).
@returns Integer time-step counter.
*/
export function getTotpCounter(timestamp = Date.now(), period = DEFAULT_TOTP_PERIOD): number {
  if (!Number.isFinite(period) || period <= 0) {
    throw new Error("TOTP period must be a positive number.");
  }

  return Math.floor(timestamp / MS_PER_SECOND / period);
}

/**
Generates an RFC 6238 TOTP code for a Base32 shared secret.

@param secret - Base32-encoded shared secret.
@param options - Period, digits, algorithm, and optional timestamp.
@returns Zero-padded numeric TOTP string.
*/
export function generateTotpCode(secret: string, options: TotpCodeOptions = {}): string {
  const period = options.period ?? DEFAULT_TOTP_PERIOD;
  const digits = options.digits ?? DEFAULT_TOTP_DIGITS;
  const algorithm = options.algorithm ?? DEFAULT_TOTP_ALGORITHM;
  const timestamp = options.timestamp ?? Date.now();

  const counter = getTotpCounter(timestamp, period);
  return generateHotpCode(secret, counter, { algorithm, digits });
}

function isConstantTimeEqualStrings(actual: string, expected: string): boolean {
  const actualBuffer = Buffer.from(actual, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  return (
    actualBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(actualBuffer, expectedBuffer)
  );
}

/**
Verifies a user-submitted TOTP code against a Base32 shared secret using constant-time
comparison, configurable clock-skew window, and optional anti-replay counter enforcement.

@param secret - Base32-encoded shared secret.
@param code - Submitted TOTP code (spaces and hyphens are stripped).
@param options - Verification options including `window` and `lastUsedCounter`.
@returns Verification result containing the matched `counter` and `delta` when valid.
*/
export function verifyTotpCode(
  secret: string,
  code: string,
  options: VerifyTotpOptions = {},
): TotpVerificationResult {
  if (typeof code !== "string") {
    return { valid: false };
  }

  const period = options.period ?? DEFAULT_TOTP_PERIOD;
  const digits = options.digits ?? DEFAULT_TOTP_DIGITS;
  const algorithm = options.algorithm ?? DEFAULT_TOTP_ALGORITHM;
  const window = options.window ?? DEFAULT_TOTP_WINDOW;
  const timestamp = options.timestamp ?? Date.now();
  const lastUsedCounter = options.lastUsedCounter;

  const normalizedCode = code.replaceAll(/[\s-]+/g, "");
  if (normalizedCode.length !== digits || !/^\d+$/.test(normalizedCode)) {
    return { valid: false };
  }

  const currentCounter = getTotpCounter(timestamp, period);
  let matchedCounter: number | undefined;
  let matchedDelta: number | undefined;

  for (let delta = -window; delta <= window; delta += 1) {
    const candidateCounter = currentCounter + delta;
    if (candidateCounter < 0) {
      continue;
    }

    const expected = generateHotpCode(secret, candidateCounter, { algorithm, digits });
    if (matchedCounter !== undefined || !isConstantTimeEqualStrings(normalizedCode, expected)) {
      continue;
    }
    matchedCounter = candidateCounter;
    matchedDelta = delta;
  }

  if (matchedCounter === undefined || matchedDelta === undefined) {
    return { valid: false };
  }

  if (typeof lastUsedCounter === "number" && matchedCounter <= lastUsedCounter) {
    return { valid: false };
  }

  return {
    valid: true,
    counter: matchedCounter,
    delta: matchedDelta,
  };
}

/**
Builds a standards-compliant `otpauth://totp/...` provisioning URI compatible with
Google Authenticator, 1Password, Authy, Bitwarden, and Apple Passwords.

@param parameters - Provisioning URI parameters.
@returns Encoded `otpauth://totp/...` URI string.
*/
export function buildOtpauthUri(parameters: {
  secret: string;
  accountName: string;
  issuer: string;
  algorithm?: TotpAlgorithm;
  digits?: TotpDigits;
  period?: number;
}): string {
  const {
    secret,
    accountName,
    issuer,
    algorithm = DEFAULT_TOTP_ALGORITHM,
    digits = DEFAULT_TOTP_DIGITS,
    period = DEFAULT_TOTP_PERIOD,
  } = parameters;

  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(accountName)}`;
  const searchParameters = new URLSearchParams({
    secret,
    issuer,
    algorithm,
    digits: String(digits),
    period: String(period),
  });

  return `otpauth://totp/${label}?${searchParameters.toString()}`;
}
