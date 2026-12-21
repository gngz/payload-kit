import crypto from "node:crypto";

import { DEFAULT_BACKUP_CODE_COUNT, MS_PER_SECOND } from "../constants";

const HKDF_INFO_ENCRYPTION = "payload-kit:totp:secret-encryption";
const HKDF_INFO_TOKEN_SIGNING = "payload-kit:totp:pending-token";
const HKDF_INFO_BACKUP_CODE = "payload-kit:totp:backup-code";

const ENCRYPTION_VERSION = "v1";
const ENCRYPTION_SEGMENT_COUNT = 4;
const SIGNED_TOKEN_SEGMENT_COUNT = 2;
const BASE64_BLOCK_LENGTH = 4;
const AES_KEY_BYTES = 32;
const AES_IV_BYTES = 12;
const AES_AUTH_TAG_BYTES = 16;
const HMAC_KEY_BYTES = 64;
const BACKUP_CODE_KEY_BYTES = 32;
const BACKUP_CODE_LENGTH = 8;
const BACKUP_CODE_GROUP_LENGTH = 4;
const CHALLENGE_NONCE_BYTES = 24;
const ASCII_CONTROL_CHAR_MAX = 0x1f;
const ASCII_DELETE_CHAR = 0x7f;

const BACKUP_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const HEX_SHA256_REGEX = /^[0-9a-f]{64}$/i;

function base64UrlEncode(input: Buffer | string): string {
  const buffer = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buffer.toString("base64").replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replaceAll("-", "+").replaceAll("_", "/");
  const remainder = padded.length % BASE64_BLOCK_LENGTH;
  const suffix = remainder === 0 ? "" : "=".repeat(BASE64_BLOCK_LENGTH - remainder);
  return Buffer.from(`${padded}${suffix}`, "base64");
}

/**
Validates an optional explicit key configuration value, rejecting empty or whitespace-only strings.

@param value - Optional configured key string.
@param optionName - Option name included in validation errors.
@returns Trimmed string or `undefined` when omitted.
*/
export function resolveOptionalKeyMaterial(
  value: string | undefined,
  optionName: string,
): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`TOTP ${optionName} must be a non-empty string when provided.`);
  }

  return trimmed;
}

function deriveKey(
  fallbackKey: string,
  explicitKey: string | undefined,
  info: string,
  length: number,
): Buffer {
  const keyMaterial = resolveOptionalKeyMaterial(explicitKey, "key") ?? fallbackKey;
  if (!keyMaterial) {
    throw new Error("A non-empty key is required for TOTP cryptographic operations.");
  }

  return Buffer.from(crypto.hkdfSync("sha512", keyMaterial, "", info, length));
}

/**
Encrypts a plaintext TOTP secret using AES-256-GCM with a domain-separated HKDF key.

@param plaintext - Raw Base32 TOTP secret.
@param fallbackSecret - Fallback master secret (e.g. `payload.secret`).
@param explicitSecret - Optional dedicated `encryptionSecret`.
@returns Versioned ciphertext string (`v1:<iv>:<authTag>:<ciphertext>`).
*/
export function encryptTotpSecret(
  plaintext: string,
  fallbackSecret: string,
  explicitSecret?: string,
): string {
  const key = deriveKey(fallbackSecret, explicitSecret, HKDF_INFO_ENCRYPTION, AES_KEY_BYTES);
  const iv = crypto.randomBytes(AES_IV_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv, {
    authTagLength: AES_AUTH_TAG_BYTES,
  });
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return [
    ENCRYPTION_VERSION,
    base64UrlEncode(iv),
    base64UrlEncode(authTag),
    base64UrlEncode(encrypted),
  ].join(":");
}

/**
Decrypts an AES-256-GCM encrypted TOTP secret produced by {@link encryptTotpSecret}.

@param ciphertext - Versioned ciphertext string (`v1:<iv>:<authTag>:<ciphertext>`).
@param fallbackSecret - Fallback master secret (e.g. `payload.secret`).
@param explicitSecret - Optional dedicated `encryptionSecret`.
@returns Decrypted Base32 TOTP secret.
@throws Error when the ciphertext is malformed or fails authentication.
*/
export function decryptTotpSecret(
  ciphertext: string,
  fallbackSecret: string,
  explicitSecret?: string,
): string {
  const parts = ciphertext.split(":");
  if (parts.length !== ENCRYPTION_SEGMENT_COUNT || parts[0] !== ENCRYPTION_VERSION) {
    throw new Error("Invalid encrypted TOTP secret format.");
  }

  const [, ivPart, tagPart, dataPart] = parts;
  if (!ivPart || !tagPart || !dataPart) {
    throw new Error("Incomplete encrypted TOTP secret payload.");
  }

  const iv = base64UrlDecode(ivPart);
  const authTag = base64UrlDecode(tagPart);

  if (iv.length !== AES_IV_BYTES || authTag.length !== AES_AUTH_TAG_BYTES) {
    throw new Error("Invalid AES-256-GCM IV or authentication tag length.");
  }

  const key = deriveKey(fallbackSecret, explicitSecret, HKDF_INFO_ENCRYPTION, AES_KEY_BYTES);
  const encrypted = base64UrlDecode(dataPart);

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv, {
    authTagLength: AES_AUTH_TAG_BYTES,
  });
  decipher.setAuthTag(authTag);

  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

/**
Signs a JSON-serializable payload with HMAC-SHA512 for stateless `HttpOnly` cookies.

@param payload - Payload object to encode and sign.
@param fallbackSecret - Fallback master secret (e.g. `payload.secret`).
@param explicitSecret - Optional dedicated `tokenSigningSecret`.
@returns Signed token string (`<base64urlPayload>.<hexSignature>`).
*/
export function signPendingToken<T extends object>(
  payload: T,
  fallbackSecret: string,
  explicitSecret?: string,
): string {
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const key = deriveKey(fallbackSecret, explicitSecret, HKDF_INFO_TOKEN_SIGNING, HMAC_KEY_BYTES);
  const signature = crypto.createHmac("sha512", key).update(encodedPayload).digest("hex");
  return `${encodedPayload}.${signature}`;
}

const HEX_SHA512_REGEX = /^[0-9a-f]{128}$/i;

/**
Verifies and decodes a signed pending token created by {@link signPendingToken}.
Returns `null` if the token is malformed, tampered with, or expired.

@param token - Signed token string.
@param fallbackSecret - Fallback master secret (e.g. `payload.secret`).
@param explicitSecret - Optional dedicated `tokenSigningSecret`.
@param now - Optional current Unix timestamp in milliseconds (default: `Date.now()`).
@returns Verified payload or `null`.
*/
export function verifyPendingToken<T extends { exp: number }>(
  token: string | undefined,
  fallbackSecret: string,
  explicitSecret?: string,
  now = Date.now(),
): T | null {
  if (!token || typeof token !== "string") {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== SIGNED_TOKEN_SEGMENT_COUNT) {
    return null;
  }

  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature || !HEX_SHA512_REGEX.test(signature)) {
    return null;
  }

  const key = deriveKey(fallbackSecret, explicitSecret, HKDF_INFO_TOKEN_SIGNING, HMAC_KEY_BYTES);
  const expectedSignature = crypto.createHmac("sha512", key).update(encodedPayload).digest("hex");

  const actualBuffer = Buffer.from(signature, "hex");
  const expectedBuffer = Buffer.from(expectedSignature, "hex");
  if (
    actualBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(actualBuffer, expectedBuffer)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(encodedPayload).toString("utf8")) as T;
    return typeof parsed === "object" &&
      parsed !== null &&
      typeof parsed.exp === "number" &&
      parsed.exp > Math.floor(now / MS_PER_SECOND)
      ? parsed
      : null;
  } catch {
    return null;
  }
}

/**
Generates human-readable single-use backup codes formatted as `XXXX-XXXX`
using an unambiguous alphabet (excluding `0`, `1`, `I`, `O`).

@param count - Number of backup codes to generate (default: `8`).
@returns Array of plaintext backup codes (display once to the user).
*/
export function generateBackupCodes(count = DEFAULT_BACKUP_CODE_COUNT): string[] {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new Error("Backup code count must be a non-negative integer.");
  }

  const codes: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const randomBytes = crypto.randomBytes(BACKUP_CODE_LENGTH);
    let raw = "";
    for (const byte of randomBytes) {
      raw += BACKUP_CODE_ALPHABET[byte % BACKUP_CODE_ALPHABET.length];
    }
    codes.push(
      `${raw.slice(0, BACKUP_CODE_GROUP_LENGTH)}-${raw.slice(BACKUP_CODE_GROUP_LENGTH, BACKUP_CODE_LENGTH)}`,
    );
  }

  return codes;
}

/**
Normalizes a user-submitted backup code by uppercasing and stripping spaces and hyphens.

@param code - Raw backup code input.
@returns Normalized alphanumeric backup code string.
*/
export function normalizeBackupCode(code: string): string {
  return code.toUpperCase().replaceAll(/[\s-]+/g, "");
}

/**
Computes a keyed HMAC-SHA256 hash of a backup code scoped to a specific user ID.

@param code - Plaintext backup code.
@param userId - Owning user identifier.
@param fallbackSecret - Fallback master secret (e.g. `payload.secret`).
@param explicitSecret - Optional dedicated secret.
@returns Lowercase hexadecimal digest string.
*/
export function hashBackupCode(
  code: string,
  userId: string | number,
  fallbackSecret: string,
  explicitSecret?: string,
): string {
  const key = deriveKey(
    fallbackSecret,
    explicitSecret,
    HKDF_INFO_BACKUP_CODE,
    BACKUP_CODE_KEY_BYTES,
  );
  const normalized = normalizeBackupCode(code);
  return crypto
    .createHmac("sha256", key)
    .update(`${String(userId)}:${normalized}`)
    .digest("hex");
}

/**
Verifies a backup code against a list of stored hashes in constant time and returns
the remaining hashes with the matched hash removed.

@param code - User-submitted backup code.
@param storedHashes - Array of stored HMAC-SHA256 hex digests.
@param userId - Owning user identifier.
@param fallbackSecret - Fallback master secret (e.g. `payload.secret`).
@param explicitSecret - Optional dedicated secret.
@returns `{ valid: true, remainingHashes }` on match, or `{ valid: false }`.
*/
export function verifyAndConsumeBackupCode(
  code: string,
  storedHashes: readonly string[] | null | undefined,
  userId: string | number,
  fallbackSecret: string,
  explicitSecret?: string,
): { valid: true; remainingHashes: string[] } | { valid: false } {
  if (!code || !storedHashes || storedHashes.length === 0) {
    return { valid: false };
  }

  const candidateHash = hashBackupCode(code, userId, fallbackSecret, explicitSecret);
  const candidateBuffer = Buffer.from(candidateHash, "hex");
  let matchedIndex = -1;

  for (const [index, storedHash] of storedHashes.entries()) {
    if (typeof storedHash !== "string" || !HEX_SHA256_REGEX.test(storedHash)) {
      continue;
    }

    const storedBuffer = Buffer.from(storedHash, "hex");
    if (
      matchedIndex === -1 &&
      storedBuffer.length === candidateBuffer.length &&
      crypto.timingSafeEqual(candidateBuffer, storedBuffer)
    ) {
      matchedIndex = index;
    }
  }

  if (matchedIndex === -1) {
    return { valid: false };
  }

  return {
    valid: true,
    remainingHashes: storedHashes.filter((_, index) => index !== matchedIndex),
  };
}

/**
Parses a `Cookie` request header into a key-value map.

@param header - Raw `Cookie` header string.
@returns Map of cookie names to decoded values.
*/
export function parseCookieHeader(header: string | null | undefined): Record<string, string> {
  if (!header) {
    return {};
  }

  const cookies: Record<string, string> = {};
  for (const segment of header.split(";")) {
    const separatorIndex = segment.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const name = segment.slice(0, separatorIndex).trim();
    if (!name) {
      continue;
    }

    const rawValue = segment.slice(separatorIndex + 1).trim();

    try {
      cookies[name] = decodeURIComponent(rawValue);
    } catch {
      cookies[name] = rawValue;
    }
  }

  return cookies;
}

/**
Serializes an HTTP `Set-Cookie` header string with secure defaults.

@param name - Cookie name.
@param value - Cookie value.
@param options - Cookie attributes.
@returns Serialized `Set-Cookie` header string.
*/
export function serializeCookie(
  name: string,
  value: string,
  options: {
    maxAge?: number;
    path?: string;
    httpOnly?: boolean;
    secure?: boolean;
    sameSite?: "Lax" | "Strict" | "None";
  } = {},
): string {
  const {
    maxAge,
    path = "/",
    httpOnly = true,
    secure = process.env.NODE_ENV === "production",
    sameSite = "Lax",
  } = options;

  const parts: string[] = [`${name}=${encodeURIComponent(value)}`];

  if (typeof maxAge === "number") {
    parts.push(`Max-Age=${Math.max(0, Math.floor(maxAge))}`);
  }
  if (path) {
    parts.push(`Path=${path}`);
  }
  if (httpOnly) {
    parts.push("HttpOnly");
  }
  if (secure) {
    parts.push("Secure");
  }
  if (sameSite) {
    parts.push(`SameSite=${sameSite}`);
  }

  return parts.join("; ");
}

/**
Generates a high-entropy random challenge nonce for binding pending MFA cookies to server state.

@returns Base64URL-encoded 24-byte nonce string.
*/
export function generateChallengeNonce(): string {
  return base64UrlEncode(crypto.randomBytes(CHALLENGE_NONCE_BYTES));
}

/**
Compares two strings in constant time to prevent timing side-channel leaks.

@param actual - First string.
@param expected - Second string.
@returns `true` when both strings have identical UTF-8 byte sequences.
*/
export function isConstantTimeEqual(actual: string, expected: string): boolean {
  const actualBuffer = Buffer.from(actual, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  return (
    actualBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(actualBuffer, expectedBuffer)
  );
}

/**
Validates that a `returnTo` path is a strictly relative internal route to prevent Open Redirect attacks.

@param candidate - Candidate redirect path.
@returns Type predicate confirming the path is a safe relative internal route.
*/
export function isSafeReturnToUrl(candidate?: unknown): candidate is string {
  if (
    typeof candidate !== "string" ||
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\")
  ) {
    return false;
  }

  for (let index = 0; index < candidate.length; index += 1) {
    const code = candidate.codePointAt(index) ?? 0;
    if (code === ASCII_DELETE_CHAR || code <= ASCII_CONTROL_CHAR_MAX) {
      return false;
    }
  }

  try {
    const parsed = new URL(candidate, "http://localhost");
    return parsed.origin === "http://localhost" && !parsed.pathname.endsWith("/login");
  } catch {
    return false;
  }
}
