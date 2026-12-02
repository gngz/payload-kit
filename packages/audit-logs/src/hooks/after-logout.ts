import type { CollectionConfig, CollectionSlug } from "payload";

import type { AuditPluginOptions } from "../types";
import { resolveAuditUserRelationshipId } from "../utils/actor";
import { extractRequestMetadata } from "../utils/metadata";

/**
Type definition for the collection `afterLogout` lifecycle hook.
*/
export type AuditAfterLogoutHook = NonNullable<
  NonNullable<CollectionConfig["hooks"]>["afterLogout"]
>[number];

/**
Creates an `afterLogout` hook for the auth collection to track user logouts.

@param usersCollectionSlug - The slug of the users collection.
@param pluginOptions - Global plugin options.
@returns An {@link AuditAfterLogoutHook} function.
*/
export function createAuditAfterLogoutHook(
  usersCollectionSlug: string,
  pluginOptions: AuditPluginOptions = {},
): AuditAfterLogoutHook {
  const auditCollectionSlug = pluginOptions.collectionSlug || "audit-logs";
  const isCaptureMetadata = pluginOptions.captureMetadata !== false;

  return async ({ req, context }) => {
    if (context?.skipAudit) {
      return;
    }

    try {
      const user = req.user;
      if (!user) {
        return;
      }

      const userRecord = user as unknown as { id?: string | number; email?: string; name?: string };
      const userEmail = userRecord.email ?? userRecord.name ?? "User";
      const userId =
        userRecord.id === undefined || userRecord.id === null ? undefined : String(userRecord.id);
      const userRelationshipId = resolveAuditUserRelationshipId(user, usersCollectionSlug);

      const metadata = isCaptureMetadata
        ? extractRequestMetadata(req, { resolveClientIp: pluginOptions.resolveClientIp })
        : undefined;
      const summary = `User ${userEmail} logged out`;

      await req.payload.create({
        collection: auditCollectionSlug as CollectionSlug,
        overrideAccess: true,
        req,
        context: {
          ...context,
          skipAudit: true,
        },
        data: {
          action: "logout",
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
        `[AuditPlugin] Failed to record logout audit log: ${(error as Error).message}`,
      );
    }
  };
}
