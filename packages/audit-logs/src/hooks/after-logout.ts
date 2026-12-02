import type { CollectionConfig } from "payload";

import type { AuditPluginOptions } from "../types";
import {
  resolveAuditUserEmail,
  resolveAuditUserId,
  resolveAuditUserRelationshipId,
} from "../utils/actor";
import { recordAuditEntry } from "../utils/writer";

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
  return async ({ req, context }) => {
    if (context?.skipAudit || !req.user) {
      return;
    }

    const userEmail = resolveAuditUserEmail(req.user, "User");
    const userId = resolveAuditUserId(req.user);
    const userRelationshipId = resolveAuditUserRelationshipId(req.user, usersCollectionSlug);

    await recordAuditEntry({
      req,
      context,
      pluginOptions,
      entry: {
        action: "logout",
        collectionName: usersCollectionSlug,
        documentId: userId ?? "unknown",
        summary: `User ${userEmail} logged out`,
        user: userRelationshipId,
        userEmail,
      },
      errorContext: "logout audit log",
    });
  };
}
