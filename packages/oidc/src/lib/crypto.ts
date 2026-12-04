import crypto from "node:crypto";

/**
Encodes a buffer or string into standard RFC 7636 base64url format (without padding).

@param input - The buffer or string to encode.
@returns Base64URL-encoded string.
*/
export function base64UrlEncode(input: Buffer | string): string {
  const buffer = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buffer.toString("base64").replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/**
Generates a cryptographically secure random string using base64url encoding.

@param byteLength - Number of random bytes to generate (default: 32 bytes).
@returns High-entropy random string.
*/
export function generateRandomString(byteLength = 32): string {
  return base64UrlEncode(crypto.randomBytes(byteLength));
}

/**
Pair of PKCE code verifier and S256 code challenge.
*/
export interface PkcePair {
  /**
  High-entropy secret string (43 to 128 characters).
  */
  codeVerifier: string;
  /**
  SHA-256 hash of the verifier, base64url-encoded.
  */
  codeChallenge: string;
  /**
  PKCE challenge method ('S256').
  */
  codeChallengeMethod: "S256";
}

/**
Generates an RFC 7636 compliant PKCE code verifier and S256 code challenge.

@returns PKCE pair object containing verifier and challenge.
*/
export function generatePkcePair(): PkcePair {
  // 64 random bytes produce an 86-character base64url string (well within 43-128 range)
  const codeVerifier = generateRandomString(64);
  const hash = crypto.createHash("sha256").update(codeVerifier).digest();
  const codeChallenge = base64UrlEncode(hash);

  return {
    codeVerifier,
    codeChallenge,
    codeChallengeMethod: "S256",
  };
}

const STATE_HKDF_INFO = "payload-kit:oidc:state";
const STATE_KEY_BYTE_LENGTH = 64;

/**
Validates an explicit `stateSigningSecret` configuration value, rejecting empty or whitespace-only strings.

@param stateSigningSecret - Optional explicit state signing secret.
@returns Trimmed secret string when provided, or `undefined` when omitted.
@throws Error if `stateSigningSecret` is provided as an empty or whitespace-only string.
*/
export function resolveStateSigningSecret(stateSigningSecret?: string): string | undefined {
  if (stateSigningSecret === undefined) {
    return undefined;
  }

  const trimmed = stateSigningSecret.trim();
  if (!trimmed) {
    throw new Error("OIDC stateSigningSecret must be a non-empty string when provided.");
  }

  return trimmed;
}

function deriveStateSigningKey(secret: string, stateSigningSecret?: string): Buffer {
  const explicitSecret = resolveStateSigningSecret(stateSigningSecret);
  const keyMaterial = explicitSecret ?? secret;
  return Buffer.from(
    crypto.hkdfSync("sha512", keyMaterial, "", STATE_HKDF_INFO, STATE_KEY_BYTE_LENGTH),
  );
}

/**
Creates an HMAC-SHA512 signature for a state value using a domain-separated HKDF-SHA512 key
to prevent cross-protocol key reuse and tampering.

@param state - The raw state token.
@param secret - Fallback master secret (e.g. `payload.secret`) used when `stateSigningSecret` is omitted.
@param stateSigningSecret - Optional dedicated secret for signing OIDC `state`.
@returns Signed state string in format `${state}.${signature}`.
*/
export function signState(state: string, secret: string, stateSigningSecret?: string): string {
  const key = deriveStateSigningKey(secret, stateSigningSecret);
  const hmac = crypto.createHmac("sha512", key).update(state).digest("hex");
  return `${state}.${hmac}`;
}

const HEX_SHA512_REGEX = /^[0-9a-f]{128}$/i;

/**
Compares two strings in constant time to prevent timing side-channel leaks.

@param actual - First string to compare.
@param expected - Second string to compare.
@param encoding - Buffer encoding used when converting strings (default: `"utf8"`).
@returns True when both strings decode to identical byte sequences.
*/
export function isConstantTimeEqual(
  actual: string,
  expected: string,
  encoding: BufferEncoding = "utf8",
): boolean {
  const actualBuffer = Buffer.from(actual, encoding);
  const expectedBuffer = Buffer.from(expected, encoding);
  return (
    actualBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(actualBuffer, expectedBuffer)
  );
}

/**
Verifies that a signed state string matches its HMAC-SHA512 signature.

@param signedState - The signed state token (`${state}.${signature}`).
@param secret - Fallback master secret (e.g. `payload.secret`) used when `stateSigningSecret` is omitted.
@param stateSigningSecret - Optional dedicated secret for signing OIDC `state`.
@returns True if the signature is valid, false otherwise.
*/
export function isValidState(
  signedState: string,
  secret: string,
  stateSigningSecret?: string,
): boolean {
  if (!signedState || typeof signedState !== "string") {
    return false;
  }

  const parts = signedState.split(".");
  if (parts.length !== 2) {
    return false;
  }

  const [state, signature] = parts;
  if (!state || !signature || !HEX_SHA512_REGEX.test(signature)) {
    return false;
  }

  const key = deriveStateSigningKey(secret, stateSigningSecret);
  const expectedHmac = crypto.createHmac("sha512", key).update(state).digest("hex");
  return isConstantTimeEqual(signature, expectedHmac, "hex");
}

/**
Serializes an HTTP cookie header string.

@param name - Cookie name.
@param value - Cookie value.
@param options - Cookie security and lifetime options.
@returns Serialized `Set-Cookie` string.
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
Computes a short, deterministic hex digest suffix from a string identifier (e.g. OIDC `sub`)
to prevent local identifier collisions after punctuation sanitization.

@param input - Input identifier string.
@param hexLength - Number of leading hex characters to return (default: 8).
@returns Lowercase hexadecimal digest prefix.
*/
export function hashIdentifierSuffix(input: string, hexLength = 8): string {
  return crypto.createHash("sha256").update(input).digest("hex").slice(0, hexLength);
}

export { isSafeReturnToUrl } from "./url";
