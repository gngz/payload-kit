import type { PayloadHandler, PayloadRequest } from "payload";

import { DEFAULT_AUTH_COLLECTION_SLUG } from "../constants";
import { getOidcDiscovery } from "../lib/discovery";
import {
  buildErrorRedirectResponse,
  resolveAdminRoute,
  resolveApiRoute,
  resolveRedirectUri,
  resolveServerUrl,
} from "../lib/http";
import { resolveSsoRuntimeSettings } from "../lib/settings";
import {
  exchangeCodeForTokens,
  OidcTokenError,
  resolveUserClaims,
  type VerifiedIdTokenMetadata,
} from "../lib/token";
import type { SanitizedOidcPluginOptions } from "../types";
import { createPayloadSessionResponse } from "./callback-session";
import { syncOrProvisionUser } from "./callback-user-sync";
import {
  assertAllowedEmailDomain,
  CallbackValidationError,
  validateCallbackRequest,
} from "./callback-validation";

/**
Creates the OAuth2 / OIDC callback endpoint handler.

@param options - Configured OIDC plugin options.
@returns PayloadHandler conforming to Payload CMS endpoints.
*/
export function createCallbackHandler(options: SanitizedOidcPluginOptions): PayloadHandler {
  return async (request: PayloadRequest): Promise<Response> => {
    const serverUrl = resolveServerUrl(request.payload);
    const adminRoute = resolveAdminRoute(request.payload);
    const apiRoute = resolveApiRoute(request.payload);
    const userCollectionSlug = options.userCollectionSlug || DEFAULT_AUTH_COLLECTION_SLUG;
    const typedSlug = userCollectionSlug as "users";

    try {
      const runtimeSettings = await resolveSsoRuntimeSettings(request.payload, options);
      if (!runtimeSettings.ssoEnabled) {
        request.payload.logger.warn?.({ msg: "OIDC callback blocked because SSO is disabled" });
        return buildErrorRedirectResponse(serverUrl, "sso_disabled", true, adminRoute);
      }

      const { code, codeVerifier, nonce, returnTo } = validateCallbackRequest(
        request,
        serverUrl,
        adminRoute,
        options.stateSigningSecret,
      );

      request.payload.logger.debug?.({
        msg: "OIDC callback request validated",
        hasReturnTo: Boolean(returnTo && returnTo !== adminRoute),
      });

      const discovery = await getOidcDiscovery(options.issuer);
      const redirectUri = resolveRedirectUri(options, serverUrl, apiRoute);

      const tokens = await exchangeCodeForTokens({
        tokenEndpoint: discovery.token_endpoint,
        code,
        codeVerifier,
        redirectUri,
        clientId: options.clientId,
        clientSecret: options.clientSecret,
      });

      let verifiedIdTokenMetadata: VerifiedIdTokenMetadata | undefined;
      const claims = await resolveUserClaims({
        idToken: tokens.id_token,
        accessToken: tokens.access_token,
        userinfoEndpoint: discovery.userinfo_endpoint,
        jwksUri: discovery.jwks_uri,
        expectedIssuer: options.issuer,
        discoveryIssuer: discovery.issuer,
        clientId: options.clientId,
        expectedNonce: nonce,
        allowedAlgorithms: options.allowedAlgorithms,
        onIdTokenVerified: (metadata) => {
          verifiedIdTokenMetadata = metadata;
        },
      });

      request.payload.logger.debug?.({
        msg: "OIDC claims resolved",
        hasSub: Boolean(claims.sub),
        hasEmail: Boolean(claims.email),
        emailVerified: claims.email_verified === true,
        ...(verifiedIdTokenMetadata?.alg && { idTokenAlg: verifiedIdTokenMetadata.alg }),
        ...(verifiedIdTokenMetadata?.kid && { idTokenKid: verifiedIdTokenMetadata.kid }),
      });

      assertAllowedEmailDomain(claims, options.allowedEmailDomains, request);

      const user = await syncOrProvisionUser({
        request,
        collectionSlug: typedSlug,
        claims,
        runtimeSettings,
        requireVerifiedEmail: options.requireVerifiedEmail,
        mapUserClaims: options.mapUserClaims,
      });

      request.payload.logger.debug?.({
        msg: "OIDC user synchronized for session",
        userId: user.id,
        authProvider: user.authProvider ?? "unknown",
      });

      const response = await createPayloadSessionResponse({
        request,
        userCollectionSlug,
        initialUser: user,
        returnTo,
        defaultReturnTo: adminRoute,
        serverUrl,
      });

      request.payload.logger.info?.({
        msg: "OIDC callback completed successfully",
        userId: user.id,
        collection: userCollectionSlug,
      });

      return response;
    } catch (error) {
      if (error instanceof CallbackValidationError || error instanceof OidcTokenError) {
        request.payload.logger.warn({
          msg: "OIDC callback rejected",
          code: error.code,
          reason: error.message,
        });
        return buildErrorRedirectResponse(serverUrl, error.code, true, adminRoute);
      }

      request.payload.logger.error({
        msg: "OIDC Callback Processing Error",
        err: error instanceof Error ? error.message : String(error),
      });

      return buildErrorRedirectResponse(serverUrl, "sso_callback_failed", true, adminRoute);
    }
  };
}
