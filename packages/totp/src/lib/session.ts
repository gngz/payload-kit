import type { CollectionConfig, PayloadRequest } from "payload";
import { generatePayloadCookie, getFieldsToSign, jwtSign } from "payload";
import { addSessionToUser } from "payload/shared";

import { DEFAULT_PAYLOAD_TOKEN_EXPIRATION_SECONDS } from "../constants";
import type { TotpUserDocument } from "../types";

/**
Result of minting a native Payload CMS authentication session.
*/
export interface MintedPayloadSession {
  authCookie: string;
  token: string;
  user: TotpUserDocument;
}

/**
Creates a native Payload CMS session for an authenticated user, running `beforeLogin` and
`afterLogin` collection hooks, creating a DB session when `useSessions` is enabled, signing
the JWT, and generating the `Set-Cookie` header value.

@param parameters - Session creation parameters.
@returns Auth cookie header string, signed JWT, and final user document.
*/
export async function mintPayloadSession(parameters: {
  request: PayloadRequest;
  userCollectionSlug: string;
  initialUser: TotpUserDocument;
}): Promise<MintedPayloadSession> {
  const { request, userCollectionSlug, initialUser } = parameters;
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
  const tokenExpiration =
    collectionAuthConfig.tokenExpiration || DEFAULT_PAYLOAD_TOKEN_EXPIRATION_SECONDS;

  if (collectionConfig.hooks?.beforeLogin?.length) {
    for (const hook of collectionConfig.hooks.beforeLogin) {
      const hookedUser = await hook({
        collection: collectionConfig as never,
        context: request.context,
        req: request,
        user: user as never,
      });
      if (hookedUser) {
        user = hookedUser as unknown as TotpUserDocument;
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
        user = hookedUser as unknown as TotpUserDocument;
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

  return {
    authCookie,
    token,
    user,
  };
}
