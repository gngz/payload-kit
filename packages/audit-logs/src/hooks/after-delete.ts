import type { CollectionAfterDeleteHook } from "payload";

import type { AuditCollectionOptions, AuditPluginOptions } from "../types";
import { resolveAuditUserEmail, resolveAuditUserRelationshipId } from "../utils/actor";
import { DEFAULT_SENSITIVE_FIELDS, sanitizeSnapshot } from "../utils/sanitize";
import { recordAuditEntry } from "../utils/writer";

/**
Creates an `afterDelete` hook for a collection to automatically generate deletion audit logs.

@param collectionSlug - The slug of the target collection.
@param collectionOptions - Per-collection auditing options.
@param pluginOptions - Global plugin options.
@returns A {@link CollectionAfterDeleteHook} function.
*/
export function createAuditAfterDeleteHook(
  collectionSlug: string,
  options: {
    collectionOptions?: AuditCollectionOptions;
    pluginOptions?: AuditPluginOptions;
  } = {},
): CollectionAfterDeleteHook {
  const { collectionOptions = {}, pluginOptions = {} } = options;
  const auditCollectionSlug = pluginOptions.collectionSlug || "audit-logs";
  const usersCollectionSlug = pluginOptions.usersCollectionSlug || "users";
  const isTrackSnapshot = collectionOptions.trackSnapshot !== false;

  const mergedExcludeFields = [
    ...(pluginOptions.globalExcludeFields || []),
    ...(collectionOptions.excludeFields || []),
  ];
  const snapshotExcludeFields = [...DEFAULT_SENSITIVE_FIELDS, ...mergedExcludeFields];

  return async ({ doc, id, req, context }) => {
    // Prevent recursive auditing loops or self-auditing
    if (collectionSlug === auditCollectionSlug || context?.skipAudit) {
      return doc;
    }

    const userEmail = resolveAuditUserEmail(req.user);
    const userRelationshipId = resolveAuditUserRelationshipId(req.user, usersCollectionSlug);

    const summary = `Deleted ${collectionSlug} (${String(id)}) by ${userEmail}`;
    const snapshot = isTrackSnapshot
      ? sanitizeSnapshot(doc, snapshotExcludeFields, collectionOptions.includeFields)
      : undefined;

    await recordAuditEntry({
      req,
      context,
      pluginOptions,
      entry: {
        action: "delete",
        collectionName: collectionSlug,
        documentId: String(id),
        summary,
        user: userRelationshipId,
        userEmail,
        snapshot: snapshot as Record<string, unknown> | undefined,
      },
      errorContext: `delete audit log for ${collectionSlug}`,
    });

    return doc;
  };
}
