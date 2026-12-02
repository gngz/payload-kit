import type { CollectionConfig, PayloadRequest } from "payload";
import { generatePayloadCookie, getFieldsToSign, jwtSign } from "payload";
import { addSessionToUser } from "payload/shared";

import { clearTemporarySsoCookies } from "../lib/http";
import { isSafeReturnToUrl } from "../lib/url";
import type { UserDocument } from "./callback-user-sync";
import { CallbackValidationError } from "./callback-validation";

/**
Creates a native Payload session, executes auth lifecycle hooks, and issues the auth cookie.

@param parameters - Session creation parameters.
@returns Redirect HTTP response with the Payload authentication cookie attached.
*/
export async function createPayloadSessionResponse(parameters: {
  request: PayloadRequest;
  userCollectionSlug: string;
  initialUser: UserDocument;
  returnTo: string;
  defaultReturnTo?: string;
  serverUrl?: string;
}): Promise<Response> {
  const {
    request,
    userCollectionSlug,
    initialUser,
    returnTo,
    defaultReturnTo = "/admin",
    serverUrl,
  } = parameters;
  let user = initialUser;

  const collectionsRecord = request.payload.collections as Record<
    string,
    { config: CollectionConfig }
  >;
  const collectionConfig = collectionsRecord[userCollectionSlug]?.config;
  if (!collectionConfig || !collectionConfig.auth) {
    throw new Error(`Collection '${userCollectionSlug}' is not configured as an auth collection.`);
  }

  const collectionAuthConfig =
    typeof collectionConfig.auth === "object" ? collectionConfig.auth : {};

  // Enforce Payload's collection-level email verification when enabled on the auth collection
  if (collectionAuthConfig.verify && user._verified !== true) {
    request.payload.logger.warn({
      msg: "OIDC login blocked because collection requires email verification and user is not verified",
      userId: user.id,
      collection: userCollectionSlug,
    });
    throw new CallbackValidationError(
      "sso_unverified_email",
      "User account email is not verified.",
    );
  }

  const tokenExpiration = collectionAuthConfig.tokenExpiration || 7200;

  if (collectionConfig.hooks?.beforeLogin?.length) {
    for (const hook of collectionConfig.hooks.beforeLogin) {
      const hookedUser = await hook({
        collection: collectionConfig as never,
        context: request.context,
        req: request,
        user: user as never,
      });
      if (hookedUser) {
        user = hookedUser as unknown as UserDocument;
      }
    }
  }

  let sid: string | undefined;
  const isUseSessions = collectionAuthConfig.useSessions !== false;

  if (isUseSessions) {
    const sessionResult = await addSessionToUser({
      collectionConfig: collectionConfig as never,
      payload: request.payload,
      req: request,
      user: user as never,
    });
    sid = sessionResult.sid;
  }

  request.payload.logger.debug?.({
    msg: "OIDC payload session prepared",
    userId: user.id,
    collection: userCollectionSlug,
    useSessions: isUseSessions,
    hasSid: Boolean(sid),
  });

  const fieldsToSign = getFieldsToSign({
    collectionConfig,
    email: user.email,
    sid,
    user: user as unknown as PayloadRequest["user"],
  });

  const { token } = await jwtSign({
    fieldsToSign,
    secret: request.payload.secret,
    tokenExpiration,
  });

  request.user = user as unknown as PayloadRequest["user"];

  if (collectionConfig.hooks?.afterLogin?.length) {
    for (const hook of collectionConfig.hooks.afterLogin) {
      const hookedUser = await hook({
        collection: collectionConfig as never,
        context: request.context,
        req: request,
        token,
        user: user as never,
      });
      if (hookedUser) {
        user = hookedUser as unknown as UserDocument;
      }
    }
  }

  const authCookie = generatePayloadCookie({
    collectionAuthConfig: collectionAuthConfig as unknown as Parameters<
      typeof generatePayloadCookie
    >[0]["collectionAuthConfig"],
    cookiePrefix: request.payload.config.cookiePrefix || "payload",
    token,
  });

  const safeReturnTo = isSafeReturnToUrl(returnTo) ? returnTo : defaultReturnTo;

  const headers = new Headers();
  headers.set("Location", safeReturnTo);
  headers.set("Cache-Control", "no-store");
  headers.set("Pragma", "no-cache");
  headers.append("Set-Cookie", authCookie);
  clearTemporarySsoCookies(headers, serverUrl);

  return new Response(undefined, {
    status: 302,
    headers,
  });
}
