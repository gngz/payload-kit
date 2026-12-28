import crypto from "node:crypto";

import {
  DEFAULT_SECRET_BYTE_LENGTH,
  DEFAULT_TOTP_DIGITS,
  DEFAULT_TOTP_PERIOD,
  DEFAULT_TOTP_WINDOW,
  MIN_SECRET_BYTE_LENGTH,
  MS_PER_SECOND,
} from "../constants";
import type { TotpCodeOptions, TotpVerificationResult, VerifyTotpOptions } from "../types";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const BASE32_LOOKUP = new Map([...BASE32_ALPHABET].map((char, index) => [char, index]));
const BITS_PER_BYTE = 8;
const BASE32_BITS = 5;
const BASE32_MASK = 0x1f;
const BYTE_MASK = 0xff;

const HOTP_COUNTER_BYTES = 8;
const HOTP_OFFSET_MASK = 0x0f;
const HOTP_MSB_MASK = 0x7f;
const SHIFT_BYTE_3 = 24;
const SHIFT_BYTE_2 = 16;
const SHIFT_BYTE_1 = 8;
const DECIMAL_RADIX = 10;

const ALGORITHM_MAP = { SHA1: "sha1", SHA256: "sha256", SHA512: "sha512" } as const;

/**
Encodes raw bytes into RFC 4648 Base32 without padding.
*/
export function base32Encode(input: Uint8Array): string {
  let output = "";
  let bits = 0;
  let value = 0;

  for (const byte of input) {
    value = (value << BITS_PER_BYTE) | byte;
    bits += BITS_PER_BYTE;
    while (bits >= BASE32_BITS) {
      output += BASE32_ALPHABET[(value >>> (bits - BASE32_BITS)) & BASE32_MASK];
      bits -= BASE32_BITS;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (BASE32_BITS - bits)) & BASE32_MASK];
  }
  return output;
}

/**
Decodes an RFC 4648 Base32 string into a `Buffer`.
*/
export function base32Decode(input: string): Buffer {
  const normalized = input.toUpperCase().replaceAll(/[\s=-]+/g, "");
  const bytes: number[] = [];
  let bits = 0;
  let value = 0;

  for (const character of normalized) {
    const mapped = BASE32_LOOKUP.get(character);
    if (mapped === undefined) {
      throw new Error(`Invalid Base32 character: "${character}"`);
    }
    value = (value << BASE32_BITS) | mapped;
    bits += BASE32_BITS;
    if (bits < BITS_PER_BYTE) continue;
    bytes.push((value >>> (bits - BITS_PER_BYTE)) & BYTE_MASK);
    bits -= BITS_PER_BYTE;
  }

  return Buffer.from(bytes);
}

/**
Generates a Base32-encoded TOTP secret (default: 20 bytes / 160 bits).
*/
export function generateTotpSecret(byteLength = DEFAULT_SECRET_BYTE_LENGTH): string {
  if (!Number.isSafeInteger(byteLength) || byteLength < MIN_SECRET_BYTE_LENGTH) {
    throw new Error(`TOTP secret byteLength must be an integer >= ${MIN_SECRET_BYTE_LENGTH}.`);
  }
  return base32Encode(crypto.randomBytes(byteLength));
}

/**
Computes an RFC 4226 HOTP code for a given integer counter.
*/
export function generateHotpCode(
  secret: string,
  counter: number,
  options: Pick<TotpCodeOptions, "algorithm" | "digits"> = {},
): string {
  if (!Number.isSafeInteger(counter) || counter < 0) {
    throw new Error("HOTP counter must be a non-negative safe integer.");
  }

  const key = base32Decode(secret);
  if (key.length === 0) {
    throw new Error("TOTP secret must not be empty.");
  }

  const digits = options.digits ?? DEFAULT_TOTP_DIGITS;
  const algorithm = options.algorithm ?? "SHA1";
  const counterBuffer = Buffer.alloc(HOTP_COUNTER_BYTES);
  counterBuffer.writeBigUInt64BE(BigInt(counter), 0);

  const digest = crypto.createHmac(ALGORITHM_MAP[algorithm], key).update(counterBuffer).digest();
  const offset = (digest.at(-1) ?? 0) & HOTP_OFFSET_MASK;
  const binary =
    (((digest[offset] ?? 0) & HOTP_MSB_MASK) << SHIFT_BYTE_3) |
    (((digest[offset + 1] ?? 0) & BYTE_MASK) << SHIFT_BYTE_2) |
    (((digest[offset + 2] ?? 0) & BYTE_MASK) << SHIFT_BYTE_1) |
    ((digest[offset + 3] ?? 0) & BYTE_MASK);

  return String(binary % DECIMAL_RADIX ** digits).padStart(digits, "0");
}

/**
Computes the RFC 6238 time-step counter for a Unix timestamp in milliseconds.
*/
export function getTotpCounter(timestamp = Date.now(), period = DEFAULT_TOTP_PERIOD): number {
  if (!Number.isFinite(period) || period <= 0) {
    throw new Error("TOTP period must be a positive number.");
  }
  return Math.floor(timestamp / MS_PER_SECOND / period);
}

/**
Generates an RFC 6238 TOTP code.
*/
export function generateTotpCode(secret: string, options: TotpCodeOptions = {}): string {
  const counter = getTotpCounter(options.timestamp, options.period);
  return generateHotpCode(secret, counter, options);
}

/**
Verifies a TOTP code in constant time with clock-skew tolerance and optional anti-replay check.
*/
export function verifyTotpCode(
  secret: string,
  code: string,
  options: VerifyTotpOptions = {},
): TotpVerificationResult {
  if (typeof code !== "string") {
    return { valid: false };
  }

  const digits = options.digits ?? DEFAULT_TOTP_DIGITS;
  const normalizedCode = code.replaceAll(/[\s-]+/g, "");
  if (normalizedCode.length !== digits || !/^\d+$/.test(normalizedCode)) {
    return { valid: false };
  }

  const window = options.window ?? DEFAULT_TOTP_WINDOW;
  const currentCounter = getTotpCounter(options.timestamp, options.period);
  const actualBuffer = Buffer.from(normalizedCode, "utf8");
  let matchedCounter: number | undefined;
  let matchedDelta: number | undefined;

  for (let delta = -window; delta <= window; delta += 1) {
    const candidateCounter = currentCounter + delta;
    if (candidateCounter < 0) continue;

    const expectedCode = generateHotpCode(secret, candidateCounter, options);
    const expectedBuffer = Buffer.from(expectedCode, "utf8");
    if (!(
      matchedCounter === undefined &&
      actualBuffer.length === expectedBuffer.length &&
      crypto.timingSafeEqual(actualBuffer, expectedBuffer)
    )) {
      continue;
    }

    matchedCounter = candidateCounter;
    matchedDelta = delta;
  }

  return matchedCounter === undefined ||
    matchedDelta === undefined ||
    (typeof options.lastUsedCounter === "number" && matchedCounter <= options.lastUsedCounter)
    ? { valid: false }
    : { valid: true, counter: matchedCounter, delta: matchedDelta };
}

/**
Builds an `otpauth://totp/...` provisioning URI for authenticator apps.
*/
export function buildOtpauthUri(parameters: {
  secret: string;
  accountName: string;
  issuer: string;
}): string {
  const label = `${encodeURIComponent(parameters.issuer)}:${encodeURIComponent(parameters.accountName)}`;
  const query = new URLSearchParams({
    secret: parameters.secret,
    issuer: parameters.issuer,
    algorithm: "SHA1",
    digits: String(DEFAULT_TOTP_DIGITS),
    period: String(DEFAULT_TOTP_PERIOD),
  });
  return `otpauth://totp/${label}?${query.toString()}`;
}
