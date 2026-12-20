import crypto from "node:crypto";

import { DEFAULT_BACKUP_CODE_COUNT } from "../constants";

const HKDF_INFO_ENCRYPTION = "payload-kit:totp:secret-encryption";
const HKDF_INFO_TOKEN_SIGNING = "payload-kit:totp:pending-token";
const HKDF_INFO_BACKUP_CODE = "payload-kit:totp:backup-code";

const ENCRYPTION_VERSION = "v1";
const AES_KEY_BYTES = 32;
const AES_IV_BYTES = 12;
const HMAC_KEY_BYTES = 64;

const BACKUP_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function base64UrlEncode(input: Buffer | string): string {
  const buffer = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buffer.toString("base64").replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replaceAll("-", "+").replaceAll("_", "/");
  const remainder = padded.length % 4;
  const suffix = remainder === 0 ? "" : "=".repeat(4 - remainder);
  return Buffer.from(`${padded}${suffix}`, "base64");
}

/**
Validates an optional explicit secret configuration value, rejecting empty or whitespace-only strings.

@param secret - Optional configured secret.
@param label - Option name included in validation errors.
@returns Trimmed secret or `undefined` when omitted.
*/
export function resolveExplicitSecret(
  secret: string | undefined,
  label: string,
): string | undefined {
  if (secret === undefined) {
    return undefined;
  }

  const trimmed = secret.trim();
  if (!trimmed) {
    throw new Error(`TOTP ${label} must be a non-empty string when provided.`);
  }

  return trimmed;
}

function deriveKey(
  fallbackSecret: string,
  explicitSecret: string | undefined,
  info: string,
  length: number,
): Buffer {
  const keyMaterial = resolveExplicitSecret(explicitSecret, "secret") ?? fallbackSecret;
  if (!keyMaterial) {
    throw new Error("A non-empty secret is required for TOTP cryptographic operations.");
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
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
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
  if (parts.length !== 4 || parts[0] !== ENCRYPTION_VERSION) {
    throw new Error("Invalid encrypted TOTP secret format.");
  }

  const [, ivPart, tagPart, dataPart] = parts;
  if (!ivPart || !tagPart || !dataPart) {
    throw new Error("Incomplete encrypted TOTP secret payload.");
  }

  const key = deriveKey(fallbackSecret, explicitSecret, HKDF_INFO_ENCRYPTION, AES_KEY_BYTES);
  const iv = base64UrlDecode(ivPart);
  const authTag = base64UrlDecode(tagPart);
  const encrypted = base64UrlDecode(dataPart);

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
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
  if (parts.length !== 2) {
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
      parsed.exp > Math.floor(now / 1000)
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
    const randomBytes = crypto.randomBytes(8);
    let raw = "";
    for (const byte of randomBytes) {
      raw += BACKUP_CODE_ALPHABET[byte % BACKUP_CODE_ALPHABET.length];
    }
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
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
  const key = deriveKey(fallbackSecret, explicitSecret, HKDF_INFO_BACKUP_CODE, 32);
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
    if (typeof storedHash !== "string" || !/^[0-9a-f]{64}$/i.test(storedHash)) {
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
