import type { Payload } from "payload";

import {
  COOKIE_NONCE_NAME,
  COOKIE_RETURN_TO_NAME,
  COOKIE_STATE_NAME,
  COOKIE_VERIFIER_NAME,
  DEFAULT_FETCH_TIMEOUT_MS,
  ENDPOINT_AUTHORIZE_PATH,
  ENDPOINT_CALLBACK_PATH,
  KNOWN_SSO_ERROR_CODES,
} from "../constants";
import type { SanitizedOidcPluginOptions } from "../types";
import { serializeCookie } from "./crypto";
import { sanitizeReturnToUrl } from "./url";

const TEMPORARY_SSO_COOKIES = [
  COOKIE_STATE_NAME,
  COOKIE_VERIFIER_NAME,
  COOKIE_NONCE_NAME,
  COOKIE_RETURN_TO_NAME,
] as const;

/**
Resolves the normalized base server URL from Payload configuration.

@param payload - Active Payload instance.
@returns Base URL without trailing slashes.
*/
export function resolveServerUrl(payload: Payload): string {
  return (payload.config.serverURL || "http://localhost:3000").replace(/\/+$/, "");
}

/**
Resolves the normalized Payload Admin route prefix (defaults to `'/admin'`).

@param payload - Active Payload instance.
@returns Normalized Admin route prefix without trailing slashes (or `'/'`).
*/
export function resolveAdminRoute(payload: Payload): string {
  const raw = payload.config?.routes?.admin?.trim();
  if (!raw) {
    return "/admin";
  }
  const normalized = raw.replace(/\/+$/, "");
  if (!normalized) {
    return "/";
  }
  return normalized.startsWith("/") ? normalized : `/${normalized}`;
}

/**
Resolves the normalized Payload API route prefix (defaults to `'/api'`).

@param payload - Active Payload instance.
@returns Normalized API route prefix without trailing slashes (or `''` when root).
*/
export function resolveApiRoute(payload: Payload): string {
  const raw = payload.config?.routes?.api?.trim();
  if (!raw) {
    return "/api";
  }
  const normalized = raw.replace(/\/+$/, "");
  if (!normalized) {
    return "";
  }
  return normalized.startsWith("/") ? normalized : `/${normalized}`;
}

/**
Resolves the OIDC callback redirect URI from options or server configuration.

@param options - Configured OIDC plugin options.
@param serverUrl - Normalized server base URL.
@param apiRoute - Normalized Payload API route prefix (defaults to `'/api'`).
@returns Absolute OIDC callback redirect URI.
*/
export function resolveRedirectUri(
  options: Pick<SanitizedOidcPluginOptions, "redirectUri">,
  serverUrl: string,
  apiRoute = "/api",
): string {
  return options.redirectUri || `${serverUrl}${apiRoute}${ENDPOINT_CALLBACK_PATH}`;
}

/**
Extracts and validates an optional relative post-login destination from a request URL.

@param rawUrl - Incoming request URL string.
@param serverUrl - Normalized server base URL.
@param defaultReturnTo - Fallback Admin route (defaults to `'/admin'`).
@returns Sanitized internal return path, defaulting to `defaultReturnTo`.
*/
export function resolveSafeReturnTo(
  rawUrl: string | undefined,
  serverUrl: string,
  defaultReturnTo = "/admin",
): string {
  const parsedRequestUrl = new URL(rawUrl || `/api${ENDPOINT_AUTHORIZE_PATH}`, serverUrl);
  return sanitizeReturnToUrl(parsedRequestUrl.searchParams.get("returnTo"), defaultReturnTo);
}

/**
Determines whether temporary SSO cookies should be marked `Secure` and prefixed with `__Host-`.

@param serverUrl - Optional server base URL.
@returns True in production or when `serverUrl` uses HTTPS.
*/
export function isSecureCookieContext(serverUrl?: string): boolean {
  return (
    process.env.NODE_ENV === "production" ||
    Boolean(serverUrl && serverUrl.trim().toLowerCase().startsWith("https://"))
  );
}

/**
Resolves the effective temporary SSO cookie name, adding the `__Host-` prefix
in secure (HTTPS/production) contexts to prevent cross-subdomain cookie tossing.

@param baseName - Unprefixed cookie name constant.
@param serverUrl - Optional server base URL.
@returns Prefixed cookie name when secure, or `baseName` on plain HTTP dev.
*/
export function resolveSsoCookieName(baseName: string, serverUrl?: string): string {
  return isSecureCookieContext(serverUrl) ? `__Host-${baseName}` : baseName;
}

/**
Appends temporary OIDC flow cookies with standard HttpOnly/SameSite=Lax hardening.

@param headers - Response headers object to mutate.
@param entries - Pairs of `[cookieName, cookieValue]`.
@param maxAgeSeconds - Cookie lifetime in seconds.
@param serverUrl - Optional server base URL used to enforce `Secure` and `__Host-` on HTTPS deployments.
*/
export function appendTemporarySsoCookies(
  headers: Headers,
  entries: ReadonlyArray<readonly [string, string]>,
  maxAgeSeconds: number,
  serverUrl?: string,
): void {
  const isSecure = isSecureCookieContext(serverUrl);

  for (const [name, value] of entries) {
    headers.append(
      "Set-Cookie",
      serializeCookie(resolveSsoCookieName(name, serverUrl), value, {
        maxAge: maxAgeSeconds,
        httpOnly: true,
        secure: isSecure,
        sameSite: "Lax",
      }),
    );
  }
}

/**
Clears all temporary OIDC flow cookies on callback completion or failure.

@param headers - Response headers object to mutate.
@param serverUrl - Optional server base URL used to match `Secure` and `__Host-` on HTTPS deployments.
*/
export function clearTemporarySsoCookies(headers: Headers, serverUrl?: string): void {
  const isSecure = isSecureCookieContext(serverUrl);
  for (const cookieName of TEMPORARY_SSO_COOKIES) {
    headers.append(
      "Set-Cookie",
      serializeCookie(resolveSsoCookieName(cookieName, serverUrl), "", {
        maxAge: 0,
        secure: isSecure,
      }),
    );
  }
}

/**
Sanitizes an OIDC error code against the known allowlist to prevent error spoofing on the login UI.

@param errorCode - Raw error code.
@returns Known safe error code or `'sso_provider_error'`.
*/
export function sanitizeSsoErrorCode(errorCode: string): string {
  return KNOWN_SSO_ERROR_CODES.has(errorCode) ? errorCode : "sso_provider_error";
}

/**
Builds a 302 redirect response to the Admin login screen with an error code.

@param serverUrl - Normalized server base URL.
@param errorCode - Error code identifier.
@param shouldClearCookies - Whether to clear temporary OIDC cookies (defaults to true).
@returns HTTP 302 Response.
*/
export function buildErrorRedirectResponse(
  serverUrl: string,
  errorCode: string,
  shouldClearCookies = true,
  adminRoute = "/admin",
): Response {
  const safeErrorCode = sanitizeSsoErrorCode(errorCode);
  const loginPath = adminRoute === "/" ? "/login" : `${adminRoute.replace(/\/+$/, "")}/login`;
  const target = new URL(`${loginPath}?error=${encodeURIComponent(safeErrorCode)}`, serverUrl);
  const headers = new Headers();
  headers.set("Location", target.href);
  headers.set("Cache-Control", "no-store");
  headers.set("Pragma", "no-cache");

  if (shouldClearCookies) {
    clearTemporarySsoCookies(headers, serverUrl);
  }

  return new Response(undefined, { status: 302, headers });
}

/**
Type guard verifying a parsed JSON value is a non-null plain object (not an array or primitive).

@param value - Unknown parsed value.
@returns True if `value` is a record object.
*/
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
Executes an outbound HTTP request with a bounded timeout and normalized error message.

@param url - Target endpoint URL.
@param init - Fetch initialization options.
@param errorContext - Contextual action prefix used on network failures.
@returns HTTP Response object.
*/
export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  errorContext: string,
): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(DEFAULT_FETCH_TIMEOUT_MS),
    });
  } catch (error) {
    throw new Error(
      `${errorContext} at '${url}': ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
}

/**
Parses a Fetch Response body as a non-null JSON object.

@param response - Successful HTTP Response.
@param url - Endpoint URL for contextual error reporting.
@param endpointLabel - Human-readable endpoint label (e.g. `'OIDC discovery'`, `'Token endpoint'`).
@returns Parsed JSON object record.
*/
export async function parseJsonObjectResponse(
  response: Response,
  url: string,
  endpointLabel: string,
): Promise<Record<string, unknown>> {
  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    throw new Error(`Invalid JSON received from ${endpointLabel} at '${url}'.`);
  }

  if (!isPlainObject(parsed)) {
    throw new Error(`${endpointLabel} at '${url}' returned a non-object JSON payload.`);
  }

  return parsed;
}

/**
Best-effort extraction of an OAuth2 `error_description` or `error` field from an error response.
Falls back cleanly to `HTTP <status>` when the body is non-JSON (e.g., proxy 502 HTML).

@param response - Non-OK HTTP Response.
@returns Safe human-readable error description.
*/
export async function readOAuthErrorDescription(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (isPlainObject(body)) {
      if (typeof body.error_description === "string" && body.error_description) {
        return body.error_description;
      }
      if (typeof body.error === "string" && body.error) {
        return body.error;
      }
    }
  } catch {
    // Ignore non-JSON error bodies and keep HTTP status fallback
  }

  return `HTTP ${response.status}`;
}
