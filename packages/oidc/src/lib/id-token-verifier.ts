import { createRemoteJWKSet, errors as joseErrors, jwtVerify } from "jose";

import { DEFAULT_FETCH_TIMEOUT_MS, TOKEN_CLOCK_SKEW_SECONDS } from "../constants";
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

const ALLOWED_ASYMMETRIC_ALGORITHMS = [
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
];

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
Cryptographically verifies an OIDC `id_token` using the provider's remote JWKS,
validating signature, `exp`, `nbf`, `aud`, `iss`, and optional `nonce`.

@param parameters - Verification parameters.
@returns Verified JWT claims object.
@throws OidcTokenError if signature or any mandatory claim verification fails.
*/
export async function verifyIdToken(parameters: {
  idToken: string;
  jwksUri?: string;
  expectedIssuer: string;
  discoveryIssuer?: string;
  clientId: string;
  expectedNonce?: string;
}): Promise<Record<string, unknown>> {
  const { idToken, jwksUri, expectedIssuer, discoveryIssuer, clientId, expectedNonce } = parameters;

  if (!jwksUri) {
    throw new OidcTokenError(
      "sso_invalid_token",
      "OIDC discovery document is missing 'jwks_uri' required to verify id_token signature.",
    );
  }

  let payload: Record<string, unknown>;
  try {
    const jwks = getRemoteJwks(jwksUri);
    const verified = await jwtVerify(idToken, jwks, {
      algorithms: ALLOWED_ASYMMETRIC_ALGORITHMS,
      audience: clientId,
      clockTolerance: TOKEN_CLOCK_SKEW_SECONDS,
      requiredClaims: ["exp"],
    });
    payload = verified.payload as Record<string, unknown>;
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

  if (expectedNonce && payload.nonce !== expectedNonce) {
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

  return payload;
}
