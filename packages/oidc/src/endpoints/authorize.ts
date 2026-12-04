import type { PayloadHandler, PayloadRequest } from "payload";

import {
  COOKIE_NONCE_NAME,
  COOKIE_RETURN_TO_NAME,
  COOKIE_STATE_NAME,
  COOKIE_VERIFIER_NAME,
  DEFAULT_SCOPES,
  SSO_COOKIE_MAX_AGE_MS,
} from "../constants";
import { generatePkcePair, generateRandomString, signState } from "../lib/crypto";
import { getOidcDiscovery } from "../lib/discovery";
import {
  appendTemporarySsoCookies,
  buildErrorRedirectResponse,
  resolveAdminRoute,
  resolveApiRoute,
  resolveRedirectUri,
  resolveSafeReturnTo,
  resolveServerUrl,
} from "../lib/http";
import { resolveSsoRuntimeSettings } from "../lib/settings";
import type { SanitizedOidcPluginOptions } from "../types";

/**
Creates the authorize endpoint handler for the OIDC plugin.

@param options - Configured OIDC plugin options.
@returns PayloadHandler conforming to Payload CMS endpoints.
*/
export function createAuthorizeHandler(options: SanitizedOidcPluginOptions): PayloadHandler {
  return async (request: PayloadRequest): Promise<Response> => {
    const serverUrl = resolveServerUrl(request.payload);
    const adminRoute = resolveAdminRoute(request.payload);
    const apiRoute = resolveApiRoute(request.payload);

    try {
      const runtimeSettings = await resolveSsoRuntimeSettings(request.payload, options);
      if (!runtimeSettings.ssoEnabled) {
        request.payload.logger.warn?.({ msg: "OIDC authorize blocked because SSO is disabled" });
        return buildErrorRedirectResponse(serverUrl, "sso_disabled", false, adminRoute);
      }

      const returnTo = resolveSafeReturnTo(request.url, serverUrl, adminRoute);

      // 1. Query OIDC discovery document
      const discovery = await getOidcDiscovery(options.issuer);

      // 2. Generate PKCE pair, cryptographic state, and OIDC nonce
      const pkce = generatePkcePair();
      const rawState = generateRandomString(32);
      const signedState = signState(rawState, request.payload.secret, options.stateSigningSecret);
      const nonce = generateRandomString(32);

      // 3. Determine redirect URI
      const redirectUri = resolveRedirectUri(options, serverUrl, apiRoute);

      // 4. Construct provider authorization URL
      const authorizationUrl = new URL(discovery.authorization_endpoint);
      authorizationUrl.searchParams.set("response_type", "code");
      authorizationUrl.searchParams.set("client_id", options.clientId);
      authorizationUrl.searchParams.set("redirect_uri", redirectUri);
      authorizationUrl.searchParams.set(
        "scope",
        (options.scopes && options.scopes.length > 0 ? options.scopes : DEFAULT_SCOPES).join(" "),
      );
      authorizationUrl.searchParams.set("state", signedState);
      authorizationUrl.searchParams.set("nonce", nonce);
      authorizationUrl.searchParams.set("code_challenge", pkce.codeChallenge);
      authorizationUrl.searchParams.set("code_challenge_method", pkce.codeChallengeMethod);

      request.payload.logger.debug?.({
        msg: "OIDC authorize redirecting to identity provider",
        redirectUri,
        hasReturnTo: returnTo !== adminRoute,
      });

      // 5. Build response with temporary security cookies
      const maxAgeSeconds = Math.floor(SSO_COOKIE_MAX_AGE_MS / 1000);
      const headers = new Headers();
      headers.set("Location", authorizationUrl.href);
      headers.set("Cache-Control", "no-store");
      headers.set("Pragma", "no-cache");

      appendTemporarySsoCookies(
        headers,
        [
          [COOKIE_STATE_NAME, signedState],
          [COOKIE_VERIFIER_NAME, pkce.codeVerifier],
          [COOKIE_NONCE_NAME, nonce],
          [COOKIE_RETURN_TO_NAME, returnTo],
        ],
        maxAgeSeconds,
        serverUrl,
      );

      return new Response(undefined, {
        status: 302,
        headers,
      });
    } catch (error) {
      request.payload.logger.error({
        msg: "OIDC Authorize Error",
        err: error instanceof Error ? error.message : String(error),
      });

      return buildErrorRedirectResponse(serverUrl, "sso_authorize_failed", false, adminRoute);
    }
  };
}
