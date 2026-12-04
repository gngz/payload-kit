import type { OidcUserClaims } from "../types";
import { fetchWithTimeout, parseJsonObjectResponse, readOAuthErrorDescription } from "./http";
import {
  type IdTokenVerificationOptions,
  OidcTokenError,
  type VerifiedIdTokenMetadata,
  verifyIdToken,
} from "./id-token-verifier";

/**
Result of exchanging an authorization code at the token endpoint.
*/
export interface TokenExchangeResponse {
  access_token: string;
  token_type: string;
  id_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  [key: string]: unknown;
}

/**
Exchanges an authorization code and PKCE code_verifier for access and ID tokens.

@param parameters - Exchange parameters.
@returns Token exchange response.
*/
export async function exchangeCodeForTokens(parameters: {
  tokenEndpoint: string;
  code: string;
  codeVerifier: string;
  redirectUri: string;
  clientId: string;
  clientSecret?: string;
}): Promise<TokenExchangeResponse> {
  const { tokenEndpoint, code, codeVerifier, redirectUri, clientId, clientSecret } = parameters;

  const bodyParameters = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    code_verifier: codeVerifier,
  });

  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "application/json",
  };

  if (clientSecret) {
    // RFC 6749 §2.3.1 requires URL-encoding client_id and client_secret prior to Basic concatenation
    const encodedCredentials = `${encodeURIComponent(clientId)}:${encodeURIComponent(clientSecret)}`;
    headers.Authorization = `Basic ${Buffer.from(encodedCredentials).toString("base64")}`;
  }

  const response = await fetchWithTimeout(
    tokenEndpoint,
    {
      method: "POST",
      headers,
      body: bodyParameters.toString(),
      redirect: "error",
    },
    "Failed to contact token endpoint",
  );

  if (!response.ok) {
    const errorDescription = await readOAuthErrorDescription(response);
    throw new Error(`Token exchange failed: ${errorDescription}`);
  }

  const data = (await parseJsonObjectResponse(
    response,
    tokenEndpoint,
    "Token endpoint",
  )) as TokenExchangeResponse;

  if (typeof data.access_token !== "string" || !data.access_token) {
    throw new Error(`Token endpoint at '${tokenEndpoint}' response is missing 'access_token'.`);
  }

  return data;
}

/**
Fetches user profile claims from the OIDC userinfo endpoint.

@param userinfoEndpoint - The provider's userinfo URL.
@param accessToken - Bearer access token.
@returns User claims returned by the provider.
*/
export async function fetchUserInfo(
  userinfoEndpoint: string,
  accessToken: string,
): Promise<Record<string, unknown>> {
  const response = await fetchWithTimeout(
    userinfoEndpoint,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      redirect: "error",
    },
    "Failed to reach userinfo endpoint",
  );

  if (!response.ok) {
    throw new Error(`Userinfo request failed with HTTP ${response.status}`);
  }

  return parseJsonObjectResponse(response, userinfoEndpoint, "Userinfo endpoint");
}

/**
Parameters accepted by {@link resolveUserClaims}.
*/
export interface ResolveUserClaimsParameters extends IdTokenVerificationOptions {
  idToken?: string;
  accessToken: string;
  userinfoEndpoint?: string;
}

/**
Result returned by {@link resolveUserClaims}.
*/
export interface ResolveUserClaimsResult {
  claims: OidcUserClaims;
  idTokenMetadata?: VerifiedIdTokenMetadata;
}

/**
Verifies the `id_token` (when present) and merges additional profile claims
from the `userinfo` endpoint, enforcing `sub` consistency per OIDC Core §5.3.2.

@param parameters - Claims resolution and verification parameters.
@returns Verified unified OIDC user claims and optional `id_token` JWS metadata.
@throws OidcTokenError when token verification or subject matching fails.
*/
export async function resolveUserClaims(
  parameters: ResolveUserClaimsParameters,
): Promise<ResolveUserClaimsResult> {
  const {
    idToken,
    accessToken,
    userinfoEndpoint,
    jwksUri,
    expectedIssuer,
    discoveryIssuer,
    clientId,
    expectedNonce,
    allowedAlgorithms,
  } = parameters;

  let claims: Record<string, unknown> = {};
  let idTokenMetadata: VerifiedIdTokenMetadata | undefined;

  if (idToken) {
    const verifiedIdToken = await verifyIdToken({
      idToken,
      jwksUri,
      expectedIssuer,
      discoveryIssuer,
      clientId,
      expectedNonce,
      allowedAlgorithms,
    });
    claims = verifiedIdToken.claims;
    idTokenMetadata = verifiedIdToken.metadata;
  } else if (expectedNonce) {
    throw new OidcTokenError(
      "sso_invalid_nonce",
      "OIDC response is missing 'id_token' required to verify nonce.",
    );
  }

  if (userinfoEndpoint) {
    try {
      const userinfo = await fetchUserInfo(userinfoEndpoint, accessToken);
      // OIDC Core §5.3.2: UserInfo sub MUST be present and match verified ID Token sub
      if (idToken && (typeof userinfo.sub !== "string" || userinfo.sub !== claims.sub)) {
        throw new OidcTokenError(
          "sso_subject_mismatch",
          "Userinfo 'sub' claim does not match verified id_token 'sub'.",
        );
      }

      claims = idToken
        ? {
            ...claims,
            ...userinfo,
            // Preserve cryptographically verified ID Token envelope claims
            sub: claims.sub,
            iss: claims.iss,
            aud: claims.aud,
            exp: claims.exp,
            nbf: claims.nbf,
            nonce: claims.nonce,
            azp: claims.azp,
          }
        : { ...claims, ...userinfo };
    } catch (error) {
      if (error instanceof OidcTokenError) {
        throw error;
      }
      // If userinfo fails but verified idToken exists, fall back safely to idToken claims
      if (!claims.sub) {
        throw new OidcTokenError(
          "sso_invalid_token",
          "Failed to retrieve user claims from both id_token and userinfo endpoint.",
        );
      }
    }
  }

  if (!claims.sub || typeof claims.sub !== "string") {
    throw new OidcTokenError(
      "sso_invalid_token",
      "OIDC token claims must include a valid 'sub' identifier.",
    );
  }

  return { claims: claims as OidcUserClaims, idTokenMetadata };
}

export {
  clearJwksCache,
  DEFAULT_ALLOWED_ASYMMETRIC_ALGORITHMS,
  type IdTokenVerificationOptions,
  OidcTokenError,
  resolveAllowedAlgorithms,
  type VerifiedIdTokenMetadata,
  verifyIdToken,
  type VerifyIdTokenParameters,
  type VerifyIdTokenResult,
} from "./id-token-verifier";
