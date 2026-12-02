import type { CollectionConfig } from "payload";

import type { AuditPluginOptions } from "../types";
import {
  resolveAuditUserEmail,
  resolveAuditUserId,
  resolveAuditUserRelationshipId,
} from "../utils/actor";
import { recordAuditEntry } from "../utils/writer";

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
  return async ({ user, req, context }) => {
    if (context?.skipAudit) {
      return user;
    }

    const userEmail = resolveAuditUserEmail(user, "Unknown User");
    const userId = resolveAuditUserId(user);
    const userRelationshipId = resolveAuditUserRelationshipId(user, usersCollectionSlug);

    await recordAuditEntry({
      req,
      context,
      pluginOptions,
      entry: {
        action: "login",
        collectionName: usersCollectionSlug,
        documentId: userId ?? "unknown",
        summary: `User ${userEmail} logged in successfully`,
        user: userRelationshipId,
        userEmail,
      },
      errorContext: "login audit log",
    });

    return user;
  };
}
