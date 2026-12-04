import type { PayloadRequest } from "payload";
import { parseCookies } from "payload";

import {
  COOKIE_NONCE_NAME,
  COOKIE_RETURN_TO_NAME,
  COOKIE_STATE_NAME,
  COOKIE_VERIFIER_NAME,
} from "../constants";
import { isConstantTimeEqual, isValidState } from "../lib/crypto";
import { resolveSsoCookieName } from "../lib/http";
import type { OidcUserClaims } from "../types";

/**
Validated OAuth2/OIDC callback query parameters and temporary session cookie values.
*/
export interface CallbackRequestContext {
  code: string;
  codeVerifier: string;
  nonce: string;
  returnTo: string;
}

/**
Typed validation error carrying an SSO error code for safe login redirect handling.
*/
export class CallbackValidationError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "CallbackValidationError";
    this.code = code;
  }
}

/**
Validates incoming callback query parameters and temporary security cookies.

@param request - Incoming Payload request.
@param serverUrl - Resolved server base URL.
@returns Validated OAuth2 / OIDC callback parameters.
*/
export function validateCallbackRequest(
  request: PayloadRequest,
  serverUrl: string,
  defaultReturnTo = "/admin",
  stateSigningSecret?: string,
): CallbackRequestContext {
  const url = new URL(request.url || "/api/sso/callback", serverUrl);
  const errorParameter = url.searchParams.get("error");
  const errorDescription = url.searchParams.get("error_description");

  if (errorParameter) {
    request.payload.logger.warn({
      msg: "OIDC provider returned an error in callback",
      error: errorParameter,
      description: errorDescription,
    });
    throw new CallbackValidationError(errorParameter, "OIDC provider returned an error.");
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  if (!code || !state) {
    throw new CallbackValidationError(
      "sso_missing_code_or_state",
      "Missing authorization code or state.",
    );
  }

  const cookieHeader = request.headers.get("cookie") || "";
  const cookies = parseCookies(new Headers({ cookie: cookieHeader }));
  const savedState = cookies.get(resolveSsoCookieName(COOKIE_STATE_NAME, serverUrl));

  if (
    !savedState ||
    !isConstantTimeEqual(savedState, state) ||
    !isValidState(state, request.payload.secret, stateSigningSecret)
  ) {
    request.payload.logger.warn({
      msg: "OIDC state validation failed or state was tampered with",
    });
    throw new CallbackValidationError("sso_invalid_state", "Invalid OIDC state.");
  }

  const codeVerifier = cookies.get(resolveSsoCookieName(COOKIE_VERIFIER_NAME, serverUrl));

  if (!codeVerifier) {
    request.payload.logger.warn({ msg: "Missing PKCE code verifier in session cookie" });
    throw new CallbackValidationError("sso_missing_verifier", "Missing PKCE verifier.");
  }

  const nonce = cookies.get(resolveSsoCookieName(COOKIE_NONCE_NAME, serverUrl));

  if (!nonce) {
    request.payload.logger.warn({ msg: "Missing OIDC nonce in session cookie" });
    throw new CallbackValidationError("sso_invalid_nonce", "Missing OIDC nonce.");
  }

  const rawReturnTo = cookies.get(resolveSsoCookieName(COOKIE_RETURN_TO_NAME, serverUrl));
  let returnTo = defaultReturnTo;
  if (rawReturnTo) {
    try {
      returnTo = decodeURIComponent(rawReturnTo);
    } catch {
      returnTo = defaultReturnTo;
    }
  }

  return {
    code,
    codeVerifier,
    nonce,
    returnTo,
  };
}

/**
Validates optional email domain allowlist against the authenticated claims.

@param claims - Verified OIDC user claims.
@param allowedEmailDomains - Optional list of permitted email domains.
@param request - Incoming Payload request.
*/
export function assertAllowedEmailDomain(
  claims: OidcUserClaims,
  allowedEmailDomains: string[] | undefined,
  request: PayloadRequest,
): void {
  if (!allowedEmailDomains || allowedEmailDomains.length === 0) {
    return;
  }

  const userEmail = claims.email?.trim().toLowerCase();
  const emailParts = userEmail ? userEmail.split("@") : [];
  const emailDomain = emailParts.length === 2 ? emailParts[1] : undefined;

  if (
    emailDomain &&
    allowedEmailDomains.some((domain) => domain.trim().toLowerCase() === emailDomain)
  ) {
    return;
  }

  request.payload.logger.warn({
    msg: "User email domain is not in the allowed domains list",
    sub: claims.sub,
  });
  throw new CallbackValidationError("sso_domain_not_allowed", "Email domain not allowed.");
}
