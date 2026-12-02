import type { CollectionConfig, CollectionSlug } from "payload";

import type { AuditPluginOptions } from "../types";
import {
  resolveAuditUserEmail,
  resolveAuditUserId,
  resolveAuditUserRelationshipId,
} from "../utils/actor";
import { extractRequestMetadata } from "../utils/metadata";

/**
Type definition for the collection `afterLogin` lifecycle hook.
*/
export type AuditAfterLoginHook = NonNullable<
  NonNullable<CollectionConfig["hooks"]>["afterLogin"]
>[number];

/**
Creates an `afterLogin` hook for the auth collection to track successful logins.

@param usersCollectionSlug - The slug of the users collection.
@param pluginOptions - Global plugin options.
@returns An {@link AuditAfterLoginHook} function.
*/
export function createAuditAfterLoginHook(
  usersCollectionSlug: string,
  pluginOptions: AuditPluginOptions = {},
): AuditAfterLoginHook {
  const auditCollectionSlug = pluginOptions.collectionSlug || "audit-logs";
  const isCaptureMetadata = pluginOptions.captureMetadata !== false;

  return async ({ user, req, context }) => {
    if (context?.skipAudit) {
      return user;
    }

    try {
      const userEmail = resolveAuditUserEmail(user, "Unknown User");
      const userId = resolveAuditUserId(user);
      const userRelationshipId = resolveAuditUserRelationshipId(user, usersCollectionSlug);

      const metadata = isCaptureMetadata
        ? extractRequestMetadata(req, { resolveClientIp: pluginOptions.resolveClientIp })
        : undefined;
      const summary = `User ${userEmail} logged in successfully`;

      await req.payload.create({
        collection: auditCollectionSlug as CollectionSlug,
        overrideAccess: true,
        req,
        context: {
          ...context,
          skipAudit: true,
        },
        data: {
          action: "login",
          collectionName: usersCollectionSlug,
          documentId: userId ?? "unknown",
          summary,
          user: userRelationshipId,
          userEmail,
          metadata,
        },
      });
    } catch (error) {
      req.payload.logger?.error?.(
        { err: error },
        `[AuditPlugin] Failed to record login audit log: ${(error as Error).message}`,
      );
    }

    return user;
  };
}
