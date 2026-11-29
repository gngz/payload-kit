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

/**
Creates an HMAC-SHA256 signature for a state value to prevent tampering.

@param state - The raw state token.
@param secret - Secret key used for signing.
@returns Signed state string in format `${state}.${signature}`.
*/
export function signState(state: string, secret: string): string {
  const hmac = crypto.createHmac("sha256", secret).update(state).digest("hex");
  return `${state}.${hmac}`;
}

const HEX_SHA256_REGEX = /^[0-9a-f]{64}$/i;

/**
Verifies that a signed state string matches its HMAC-SHA256 signature.

@param signedState - The signed state token (`${state}.${signature}`).
@param secret - Secret key used for verification.
@returns True if the signature is valid, false otherwise.
*/
export function isValidState(signedState: string, secret: string): boolean {
  if (!signedState || typeof signedState !== "string") {
    return false;
  }

  const parts = signedState.split(".");
  if (parts.length !== 2) {
    return false;
  }

  const [state, signature] = parts;
  if (!state || !signature || !HEX_SHA256_REGEX.test(signature)) {
    return false;
  }

  const expectedHmac = crypto.createHmac("sha256", secret).update(state).digest("hex");

  // Constant-time comparison to prevent timing attacks
  const signatureBuffer = Buffer.from(signature, "hex");
  const expectedBuffer = Buffer.from(expectedHmac, "hex");

  return (
    signatureBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(signatureBuffer, expectedBuffer)
  );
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
