import type { OidcDiscoveryDocument } from "../types";
import { fetchWithTimeout, parseJsonObjectResponse } from "./http";

/**
In-memory cache for OIDC discovery documents to avoid redundant HTTP lookups.
*/
interface CachedDiscovery {
  document: OidcDiscoveryDocument;
  expiresAt: number;
}

const discoveryCache = new Map<string, CachedDiscovery>();

/**
Default cache time-to-live: 1 hour in milliseconds.
*/
const DEFAULT_DISCOVERY_TTL_MS = 60 * 60 * 1000;

/**
Normalizes an issuer URL by lowercasing scheme/host (RFC 3986) and stripping trailing slashes.

@param issuerUrl - Raw issuer URL string.
@returns Cleaned URL string without trailing slashes.
*/
export function normalizeIssuerUrl(issuerUrl: string): string {
  const trimmed = issuerUrl.trim().replace(/\/+$/, "");
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "")
      : trimmed;
  } catch {
    return trimmed;
  }
}

/**
Checks if two issuer URLs match, allowing localhost and 127.0.0.1 equivalence in development.

@param received - The issuer URL received in the token claims or discovery document.
@param expected - The expected issuer URL from plugin options.
@returns True if issuers match, false otherwise.
*/
export function isMatchingIssuer(received: string, expected: string): boolean {
  const normReceived = normalizeIssuerUrl(received);
  const normExpected = normalizeIssuerUrl(expected);
  if (normReceived === normExpected) return true;
  if (process.env.NODE_ENV !== "production") {
    const receivedNormalized = normReceived.replace("://127.0.0.1", "://localhost");
    const expectedNormalized = normExpected.replace("://127.0.0.1", "://localhost");
    if (receivedNormalized === expectedNormalized) return true;
  }
  return false;
}

/**
Validates that an OIDC URL is syntactically valid and uses HTTPS in production.

@param label - Context label for error reporting (e.g. `'issuer'`, `'token_endpoint'`).
@param rawUrl - Candidate URL string.
@throws Error if the URL is invalid or non-HTTPS in production.
*/
function assertValidEndpointUrl(label: string, rawUrl: string): void {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    const prefix =
      label === "issuer"
        ? "Invalid OIDC issuer URL"
        : `OIDC discovery '${label}' is not a valid URL:`;
    throw new Error(`${prefix} '${rawUrl}'.`);
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(
      `Unsupported OIDC '${label}' URL protocol '${parsed.protocol}' in '${rawUrl}'.`,
    );
  }

  if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") {
    throw new Error(
      `Insecure OIDC '${label}' URL '${rawUrl}'. OIDC specifications require HTTPS in production environments.`,
    );
  }
}

/**
Fetches and caches the OpenID Connect discovery document from `/.well-known/openid-configuration`.

@param issuerUrl - The base URL of the OIDC provider (e.g. `https://id.example.com`).
@param shouldForceRefresh - Whether to bypass cache and fetch fresh configuration.
@returns Parsed OIDC discovery document.
@throws Error if the document cannot be fetched, fails validation, or is missing mandatory endpoints.
*/
export async function getOidcDiscovery(
  issuerUrl: string,
  shouldForceRefresh = false,
): Promise<OidcDiscoveryDocument> {
  const normalizedIssuer = normalizeIssuerUrl(issuerUrl);
  assertValidEndpointUrl("issuer", normalizedIssuer);

  const now = Date.now();

  if (!shouldForceRefresh) {
    const cached = discoveryCache.get(normalizedIssuer);
    if (cached && cached.expiresAt > now) {
      return cached.document;
    }
  }

  const discoveryUrl = `${normalizedIssuer}/.well-known/openid-configuration`;
  const response = await fetchWithTimeout(
    discoveryUrl,
    {
      method: "GET",
      headers: { Accept: "application/json" },
      redirect: "error",
    },
    "Failed to connect to OIDC provider discovery endpoint",
  );

  if (!response.ok) {
    throw new Error(
      `OIDC discovery request to '${discoveryUrl}' failed with HTTP ${response.status} (${response.statusText}).`,
    );
  }

  const document = (await parseJsonObjectResponse(
    response,
    discoveryUrl,
    "OIDC discovery",
  )) as OidcDiscoveryDocument;

  if (!document.authorization_endpoint || !document.token_endpoint) {
    throw new Error(
      `OIDC discovery document at '${discoveryUrl}' is missing mandatory 'authorization_endpoint' or 'token_endpoint'.`,
    );
  }

  if (typeof document.issuer !== "string" || !document.issuer.trim()) {
    throw new Error(`OIDC discovery document at '${discoveryUrl}' is missing mandatory 'issuer'.`);
  }

  if (!isMatchingIssuer(document.issuer, normalizedIssuer)) {
    throw new Error(
      `OIDC discovery issuer mismatch: expected '${normalizedIssuer}', received '${document.issuer}'.`,
    );
  }

  assertValidEndpointUrl("authorization_endpoint", document.authorization_endpoint);
  assertValidEndpointUrl("token_endpoint", document.token_endpoint);
  if (document.userinfo_endpoint) {
    assertValidEndpointUrl("userinfo_endpoint", document.userinfo_endpoint);
  }
  if (document.jwks_uri) {
    assertValidEndpointUrl("jwks_uri", document.jwks_uri);
  }

  discoveryCache.set(normalizedIssuer, {
    document,
    expiresAt: now + DEFAULT_DISCOVERY_TTL_MS,
  });

  return document;
}

/**
Clears the discovery cache (primarily used in unit testing or manual reloads).
*/
export function clearDiscoveryCache(): void {
  discoveryCache.clear();
}
