import { createRemoteJWKSet, errors as joseErrors, jwtVerify } from "jose";

import { DEFAULT_FETCH_TIMEOUT_MS, TOKEN_CLOCK_SKEW_SECONDS } from "../constants";
import { isConstantTimeEqual } from "./crypto";
import { isMatchingIssuer } from "./discovery";

/**
Typed verification error carrying a safe SSO error code for login redirects.
*/
export class OidcTokenError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "OidcTokenError";
    this.code = code;
  }
}

/**
Default asymmetric JWS algorithms accepted for OIDC `id_token` verification,
covering classical RSA/ECDSA/EdDSA and NIST FIPS 204 ML-DSA (RFC 9964).
*/
export const DEFAULT_ALLOWED_ASYMMETRIC_ALGORITHMS: readonly string[] = [
  "RS256",
  "RS384",
  "RS512",
  "ES256",
  "ES384",
  "ES512",
  "PS256",
  "PS384",
  "PS512",
  "EdDSA",
  "ML-DSA-44",
  "ML-DSA-65",
  "ML-DSA-87",
];

/**
Metadata extracted from the verified `id_token` JWS protected header.
*/
export interface VerifiedIdTokenMetadata {
  /**
  Verified JWS `alg` header (e.g. `"ES256"`, `"ML-DSA-65"`).
  */
  alg?: string;
  /**
  Verified JWS `kid` header, when present.
  */
  kid?: string;
}

/**
Validates and normalizes a list of allowed asymmetric JWS algorithms for JWKS verification.
Always rejects empty lists, `"none"`, and symmetric HMAC (`HS*`) algorithms.

@param allowedAlgorithms - Optional custom algorithm allowlist; defaults to {@link DEFAULT_ALLOWED_ASYMMETRIC_ALGORITHMS}.
@returns Deduplicated array of allowed asymmetric JWS algorithm identifiers.
@throws OidcTokenError if the allowlist is empty or contains an unsafe/symmetric algorithm.
*/
export function resolveAllowedAlgorithms(allowedAlgorithms?: readonly string[]): string[] {
  if (allowedAlgorithms === undefined) {
    return [...DEFAULT_ALLOWED_ASYMMETRIC_ALGORITHMS];
  }

  if (allowedAlgorithms.length === 0) {
    throw new OidcTokenError(
      "sso_invalid_token",
      "OIDC allowedAlgorithms must contain at least one asymmetric JWS algorithm.",
    );
  }

  const normalized: string[] = [];
  const seen = new Set<string>();

  for (const rawAlgorithm of allowedAlgorithms) {
    const algorithm = typeof rawAlgorithm === "string" ? rawAlgorithm.trim() : "";
    const upper = algorithm.toUpperCase();
    if (!algorithm || upper === "NONE" || upper.startsWith("HS")) {
      throw new OidcTokenError(
        "sso_invalid_token",
        `OIDC JWKS verification does not allow unsafe or symmetric JWS algorithm '${String(rawAlgorithm)}'.`,
      );
    }

    if (seen.has(algorithm)) {
      continue;
    }

    seen.add(algorithm);
    normalized.push(algorithm);
  }

  return normalized;
}

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function getRemoteJwks(jwksUri: string): ReturnType<typeof createRemoteJWKSet> {
  const cached = jwksCache.get(jwksUri);
  if (cached) {
    return cached;
  }

  const jwks = createRemoteJWKSet(new URL(jwksUri), {
    timeoutDuration: DEFAULT_FETCH_TIMEOUT_MS,
  });
  jwksCache.set(jwksUri, jwks);
  return jwks;
}

/**
Clears the cached remote JWKS resolvers (used in unit testing).
*/
export function clearJwksCache(): void {
  jwksCache.clear();
}

/**
Shared JWKS and claim verification options for OIDC `id_token` validation.
*/
export interface IdTokenVerificationOptions {
  jwksUri?: string;
  expectedIssuer: string;
  discoveryIssuer?: string;
  clientId: string;
  expectedNonce?: string;
  allowedAlgorithms?: readonly string[];
}

/**
Parameters accepted by {@link verifyIdToken}.
*/
export interface VerifyIdTokenParameters extends IdTokenVerificationOptions {
  idToken: string;
}

/**
Result returned by {@link verifyIdToken}.
*/
export interface VerifyIdTokenResult {
  claims: Record<string, unknown>;
  metadata: VerifiedIdTokenMetadata;
}

/**
Cryptographically verifies an OIDC `id_token` using the provider's remote JWKS,
validating signature, `exp`, `nbf`, `aud`, `iss`, and optional `nonce`.

@param parameters - Verification parameters.
@returns Verified JWT claims and JWS header metadata.
@throws OidcTokenError if signature or any mandatory claim verification fails.
*/
export async function verifyIdToken(
  parameters: VerifyIdTokenParameters,
): Promise<VerifyIdTokenResult> {
  const {
    idToken,
    jwksUri,
    expectedIssuer,
    discoveryIssuer,
    clientId,
    expectedNonce,
    allowedAlgorithms,
  } = parameters;

  if (!jwksUri) {
    throw new OidcTokenError(
      "sso_invalid_token",
      "OIDC discovery document is missing 'jwks_uri' required to verify id_token signature.",
    );
  }

  const algorithms = resolveAllowedAlgorithms(allowedAlgorithms);

  let payload: Record<string, unknown>;
  let verifiedMetadata: VerifiedIdTokenMetadata;
  try {
    const jwks = getRemoteJwks(jwksUri);
    const verified = await jwtVerify(idToken, jwks, {
      algorithms,
      audience: clientId,
      clockTolerance: TOKEN_CLOCK_SKEW_SECONDS,
      requiredClaims: ["exp"],
    });
    payload = verified.payload as Record<string, unknown>;
    const { alg, kid } = verified.protectedHeader;
    verifiedMetadata = { alg, kid };
  } catch (error) {
    if (error instanceof joseErrors.JWTExpired) {
      throw new OidcTokenError("sso_token_expired", "OIDC ID token has expired.");
    }
    if (error instanceof joseErrors.JWTClaimValidationFailed) {
      if (error.claim === "nbf") {
        throw new OidcTokenError("sso_token_not_active", "OIDC ID token is not yet active (nbf).");
      }
      if (error.claim === "aud") {
        throw new OidcTokenError("sso_audience_mismatch", "OIDC ID token audience mismatch.");
      }
      throw new OidcTokenError(
        "sso_invalid_token",
        `OIDC ID token claim validation failed: ${error.claim}.`,
      );
    }
    throw new OidcTokenError(
      "sso_invalid_token",
      `OIDC ID token signature verification failed: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }

  if (typeof payload.iss !== "string" || !payload.iss) {
    throw new OidcTokenError("sso_issuer_mismatch", "OIDC ID token is missing required 'iss'.");
  }

  const isMatchesConfiguredIssuer = isMatchingIssuer(payload.iss, expectedIssuer);
  const isMatchesDiscoveryIssuer = Boolean(
    discoveryIssuer && isMatchingIssuer(payload.iss, discoveryIssuer),
  );
  if (!isMatchesConfiguredIssuer && !isMatchesDiscoveryIssuer) {
    throw new OidcTokenError(
      "sso_issuer_mismatch",
      `OIDC ID token issuer '${payload.iss}' does not match expected issuer '${expectedIssuer}'.`,
    );
  }

  if (
    expectedNonce &&
    (typeof payload.nonce !== "string" || !isConstantTimeEqual(payload.nonce, expectedNonce))
  ) {
    throw new OidcTokenError("sso_invalid_nonce", "OIDC ID token nonce validation failed.");
  }

  // OIDC Core §3.1.3.7 rules 4-5: validate authorized party (azp) when multiple audiences
  // are present or when azp is explicitly included in the ID Token.
  if (
    (Array.isArray(payload.aud) && payload.aud.length > 1 && payload.azp !== clientId) ||
    (payload.azp !== undefined && payload.azp !== clientId)
  ) {
    throw new OidcTokenError(
      "sso_audience_mismatch",
      "OIDC ID token authorized party (azp) does not match client_id.",
    );
  }

  return { claims: payload, metadata: verifiedMetadata };
}
