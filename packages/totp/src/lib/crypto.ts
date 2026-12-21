import crypto from "node:crypto";

import { DEFAULT_BACKUP_CODE_COUNT, MS_PER_SECOND } from "../constants";

const HKDF_INFO_ENCRYPTION = "payload-kit:totp:secret-encryption";
const HKDF_INFO_TOKEN_SIGNING = "payload-kit:totp:token";
const HKDF_INFO_BACKUP_CODE = "payload-kit:totp:backup-code";

const ENCRYPTION_VERSION = "v1";
const ENCRYPTION_SEGMENTS = 4;
const SIGNED_TOKEN_SEGMENTS = 2;
const AES_KEY_BYTES = 32;
const AES_IV_BYTES = 12;
const AES_AUTH_TAG_BYTES = 16;
const HMAC_KEY_BYTES = 64;
const BACKUP_CODE_KEY_BYTES = 32;
const BACKUP_CODE_LENGTH = 8;
const BACKUP_CODE_GROUP_LENGTH = 4;

const BACKUP_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const HEX_SHA512_REGEX = /^[0-9a-f]{128}$/i;
const HEX_SHA256_REGEX = /^[0-9a-f]{64}$/i;

function deriveKey(masterKey: string, info: string, length: number): Buffer {
  if (!masterKey) {
    throw new Error("A non-empty master key is required for TOTP cryptographic operations.");
  }
  return Buffer.from(crypto.hkdfSync("sha512", masterKey, "", info, length));
}

/**
Compares two UTF-8 strings in constant time.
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
Encrypts a TOTP secret using AES-256-GCM (`authTagLength: 16`) with an HKDF-derived key.
*/
export function encryptTotpSecret(plaintext: string, masterKey: string): string {
  const key = deriveKey(masterKey, HKDF_INFO_ENCRYPTION, AES_KEY_BYTES);
  const iv = crypto.randomBytes(AES_IV_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv, {
    authTagLength: AES_AUTH_TAG_BYTES,
  });
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);

  return [
    ENCRYPTION_VERSION,
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    encrypted.toString("base64url"),
  ].join(":");
}

/**
Decrypts an AES-256-GCM ciphertext created by {@link encryptTotpSecret}.
*/
export function decryptTotpSecret(ciphertext: string, masterKey: string): string {
  const parts = ciphertext.split(":");
  if (parts.length !== ENCRYPTION_SEGMENTS || parts[0] !== ENCRYPTION_VERSION) {
    throw new Error("Invalid encrypted TOTP secret format.");
  }

  const [, ivPart, tagPart, dataPart] = parts;
  if (!ivPart || !tagPart || !dataPart) {
    throw new Error("Incomplete encrypted TOTP secret payload.");
  }

  const iv = Buffer.from(ivPart, "base64url");
  const authTag = Buffer.from(tagPart, "base64url");
  if (iv.length !== AES_IV_BYTES || authTag.length !== AES_AUTH_TAG_BYTES) {
    throw new Error("Invalid AES-256-GCM IV or authentication tag length.");
  }

  const key = deriveKey(masterKey, HKDF_INFO_ENCRYPTION, AES_KEY_BYTES);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv, {
    authTagLength: AES_AUTH_TAG_BYTES,
  });
  decipher.setAuthTag(authTag);

  return Buffer.concat([
    decipher.update(Buffer.from(dataPart, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

/**
Signs a JSON payload with HMAC-SHA512 for `HttpOnly` cookies.
*/
export function signToken<T extends object>(payload: T, masterKey: string): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const key = deriveKey(masterKey, HKDF_INFO_TOKEN_SIGNING, HMAC_KEY_BYTES);
  const signature = crypto.createHmac("sha512", key).update(encoded).digest("hex");
  return `${encoded}.${signature}`;
}

/**
Verifies and decodes a signed cookie token created by {@link signToken}.
*/
export function verifyToken<T extends { exp: number }>(
  token: string | undefined,
  masterKey: string,
  now = Date.now(),
): T | null {
  if (!token || typeof token !== "string") {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== SIGNED_TOKEN_SEGMENTS) {
    return null;
  }

  const [encoded, signature] = parts;
  if (!encoded || !signature || !HEX_SHA512_REGEX.test(signature)) {
    return null;
  }

  const key = deriveKey(masterKey, HKDF_INFO_TOKEN_SIGNING, HMAC_KEY_BYTES);
  const expected = crypto.createHmac("sha512", key).update(encoded).digest("hex");
  if (!crypto.timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expected, "hex"))) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T;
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
Generates single-use backup codes formatted as `XXXX-XXXX`.
*/
export function generateBackupCodes(count = DEFAULT_BACKUP_CODE_COUNT): string[] {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new Error("Backup code count must be a non-negative integer.");
  }

  return Array.from({ length: count }, () => {
    let raw = "";
    for (const byte of crypto.randomBytes(BACKUP_CODE_LENGTH)) {
      raw += BACKUP_CODE_ALPHABET[byte % BACKUP_CODE_ALPHABET.length];
    }
    return `${raw.slice(0, BACKUP_CODE_GROUP_LENGTH)}-${raw.slice(BACKUP_CODE_GROUP_LENGTH)}`;
  });
}

/**
Computes a user-scoped HMAC-SHA256 digest of a backup code.
*/
export function hashBackupCode(code: string, userId: string | number, masterKey: string): string {
  const key = deriveKey(masterKey, HKDF_INFO_BACKUP_CODE, BACKUP_CODE_KEY_BYTES);
  const normalized = code.toUpperCase().replaceAll(/[\s-]+/g, "");
  return crypto
    .createHmac("sha256", key)
    .update(`${String(userId)}:${normalized}`)
    .digest("hex");
}

/**
Verifies a backup code in constant time and returns remaining hashes on match.
*/
export function verifyAndConsumeBackupCode(
  code: string,
  storedHashes: readonly string[] | null | undefined,
  userId: string | number,
  masterKey: string,
): { valid: true; remainingHashes: string[] } | { valid: false } {
  if (!code || !storedHashes?.length) {
    return { valid: false };
  }

  const candidate = Buffer.from(hashBackupCode(code, userId, masterKey), "hex");
  let matchedIndex = -1;

  for (const [index, storedHash] of storedHashes.entries()) {
    if (typeof storedHash !== "string" || !HEX_SHA256_REGEX.test(storedHash)) {
      continue;
    }
    const stored = Buffer.from(storedHash, "hex");
    if (
      matchedIndex === -1 &&
      stored.length === candidate.length &&
      crypto.timingSafeEqual(candidate, stored)
    ) {
      matchedIndex = index;
    }
  }

  return matchedIndex === -1
    ? { valid: false }
    : { valid: true, remainingHashes: storedHashes.filter((_, index) => index !== matchedIndex) };
}

/**
Serializes an `HttpOnly` `Set-Cookie` header string.
*/
export function serializeCookie(
  name: string,
  value: string,
  options: { maxAge?: number; secure?: boolean } = {},
): string {
  const isSecure = options.secure ?? process.env.NODE_ENV === "production";
  const parts = [`${name}=${encodeURIComponent(value)}`, "Path=/", "HttpOnly", "SameSite=Lax"];
  if (typeof options.maxAge === "number") {
    parts.push(`Max-Age=${Math.max(0, Math.floor(options.maxAge))}`);
  }
  if (isSecure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}
