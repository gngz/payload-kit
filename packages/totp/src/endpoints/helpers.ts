import type { CollectionConfig, PayloadRequest } from "payload";

import {
  COOKIE_PENDING_MFA_NAME,
  COOKIE_PENDING_SETUP_NAME,
  HTTP_STATUS,
  TOTP_FIELDS,
} from "../constants";
import { parseCookieHeader, serializeCookie, verifyPendingToken } from "../lib/crypto";
import type {
  PendingMfaPayload,
  PendingSetupPayload,
  ResolvedTotpPluginOptions,
  TotpUserDocument,
} from "../types";

/**
Builds a `Cache-Control: no-store` JSON `Response`.

@param body - JSON-serializable response body.
@param status - HTTP status code (default: `200`).
@param headers - Optional existing `Headers` instance to attach cookies or extra headers.
@returns Standard `Response`.
*/
export function jsonResponse(
  body: unknown,
  status: number = HTTP_STATUS.OK,
  headers?: Headers,
): Response {
  const responseHeaders = headers ?? new Headers();
  responseHeaders.set("Content-Type", "application/json; charset=utf-8");
  responseHeaders.set("Cache-Control", "no-store");
  responseHeaders.set("Pragma", "no-cache");

  return Response.json(body, {
    status,
    headers: responseHeaders,
  });
}

/**
Safely parses a JSON request body into a plain record.

@param request - Incoming Payload request.
@returns Parsed record or `null` when invalid or missing.
*/
export async function parseJsonBody(
  request: PayloadRequest,
): Promise<Record<string, unknown> | null> {
  try {
    if (typeof request.json === "function") {
      const parsed: unknown = await request.json();
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
Determines whether `Secure` cookies should be emitted for the current request/environment.

@param request - Incoming Payload request.
@returns `true` when running in production or behind HTTPS.
*/
export function isSecureRequest(request: PayloadRequest): boolean {
  const serverUrl = request.payload.config.serverURL;
  if (typeof serverUrl === "string" && serverUrl.startsWith("https://")) {
    return true;
  }
  const forwardedProto = request.headers?.get("x-forwarded-proto");
  return (
    forwardedProto?.split(",", 1)[0]?.trim() === "https" || process.env.NODE_ENV === "production"
  );
}

/**
Resolves the effective cookie name, adding the `__Host-` prefix when running over HTTPS
to prevent subdomain cookie tossing.

@param baseName - Base cookie name.
@param isSecure - Whether the cookie is emitted with `Secure`.
@returns Effective cookie name.
*/
export function resolveTotpCookieName(baseName: string, isSecure: boolean): string {
  return isSecure ? `__Host-${baseName}` : baseName;
}

/**
Reads a named cookie from a `PayloadRequest`.

@param request - Incoming Payload request.
@param cookieName - Cookie name to read.
@returns Decoded cookie value or `undefined`.
*/
export function readRequestCookie(request: PayloadRequest, cookieName: string): string | undefined {
  const cookieHeader = request.headers?.get("cookie");
  const cookies = parseCookieHeader(cookieHeader);
  return cookies[cookieName];
}

/**
Appends a `Set-Cookie` header that clears a cookie immediately.

@param headers - Target response headers.
@param name - Base cookie name.
@param isSecure - Whether the `Secure` attribute should be set.
*/
export function clearCookie(headers: Headers, name: string, isSecure: boolean): void {
  headers.append(
    "Set-Cookie",
    serializeCookie(resolveTotpCookieName(name, isSecure), "", {
      maxAge: 0,
      httpOnly: true,
      sameSite: "Lax",
      secure: isSecure,
      path: "/",
    }),
  );
}

/**
Reads and verifies the pending MFA login cookie from the request.

@param request - Incoming Payload request.
@param options - Resolved TOTP plugin options.
@returns Verified pending MFA payload or `null`.
*/
export function readPendingMfaCookie(
  request: PayloadRequest,
  options: ResolvedTotpPluginOptions,
): PendingMfaPayload | null {
  const cookieName = resolveTotpCookieName(COOKIE_PENDING_MFA_NAME, isSecureRequest(request));
  const raw = readRequestCookie(request, cookieName);
  const payload = verifyPendingToken<PendingMfaPayload>(
    raw,
    request.payload.secret,
    options.tokenSigningSecret,
  );
  return payload && payload.collection === options.userCollectionSlug ? payload : null;
}

/**
Reads and verifies the pending TOTP setup cookie from the request.

@param request - Incoming Payload request.
@param options - Resolved TOTP plugin options.
@returns Verified pending setup payload or `null`.
*/
export function readPendingSetupCookie(
  request: PayloadRequest,
  options: ResolvedTotpPluginOptions,
): PendingSetupPayload | null {
  const cookieName = resolveTotpCookieName(COOKIE_PENDING_SETUP_NAME, isSecureRequest(request));
  const raw = readRequestCookie(request, cookieName);
  const payload = verifyPendingToken<PendingSetupPayload>(
    raw,
    request.payload.secret,
    options.tokenSigningSecret,
  );
  return payload && payload.collection === options.userCollectionSlug ? payload : null;
}

/**
Evaluates whether TOTP is required for a given user based on `options.enforce`.

@param options - Resolved TOTP plugin options.
@param user - Target user document.
@param request - Incoming Payload request.
@returns `true` if TOTP enrollment is enforced for this user.
*/
export function isTotpRequiredForUser(
  options: ResolvedTotpPluginOptions,
  user: TotpUserDocument,
  request: PayloadRequest,
): boolean {
  return typeof options.enforce === "function"
    ? Boolean(options.enforce(user, request))
    : options.enforce === true;
}

/**
Loads a user document by ID using `overrideAccess: true` so private TOTP fields are accessible.

@param request - Incoming Payload request.
@param collectionSlug - Auth collection slug.
@param userId - User identifier.
@returns Full user document or `null`.
*/
export async function findUserById(
  request: PayloadRequest,
  collectionSlug: string,
  userId: string | number,
): Promise<TotpUserDocument | null> {
  try {
    const document = await request.payload.findByID({
      collection: collectionSlug as "users",
      id: userId,
      overrideAccess: true,
      showHiddenFields: true,
      req: request,
    });
    return (document as unknown as TotpUserDocument) ?? null;
  } catch {
    return null;
  }
}

/**
Strips private TOTP secret fields and password internals before returning a user object in JSON.

@param user - Full user document.
@returns Safe user representation without secret fields.
*/
export function sanitizeUserForResponse(user: TotpUserDocument): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  const blockedKeys = new Set<string>([
    TOTP_FIELDS.secret,
    TOTP_FIELDS.backupCodes,
    TOTP_FIELDS.lastUsedCounter,
    TOTP_FIELDS.failedAttempts,
    TOTP_FIELDS.challengeNonce,
    "sessions",
    "hash",
    "salt",
    "password",
    "resetPasswordToken",
    "resetPasswordExpiration",
    "_verificationToken",
  ]);

  for (const [key, value] of Object.entries(user)) {
    if (!blockedKeys.has(key)) {
      sanitized[key] = value;
    }
  }

  return sanitized;
}

/**
Resolves the auth collection configuration from `payload.collections`.

@param request - Incoming Payload request.
@param collectionSlug - Auth collection slug.
@returns CollectionConfig or `undefined`.
*/
export function getAuthCollectionConfig(
  request: PayloadRequest,
  collectionSlug: string,
): CollectionConfig | undefined {
  const collectionsRecord = request.payload.collections as Record<
    string,
    { config: CollectionConfig }
  >;
  return collectionsRecord[collectionSlug]?.config;
}
