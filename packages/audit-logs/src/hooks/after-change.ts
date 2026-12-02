import type { CollectionAfterChangeHook } from "payload";

import type { AuditCollectionOptions, AuditPluginOptions } from "../types";
import { resolveAuditUserEmail, resolveAuditUserRelationshipId } from "../utils/actor";
import { resolveUpdateAuditDiff } from "../utils/diff";
import { DEFAULT_SENSITIVE_FIELDS, sanitizeSnapshot } from "../utils/sanitize";
import { recordAuditEntry } from "../utils/writer";

/**
Creates an `afterChange` hook for a collection to automatically generate audit logs.

@param collectionSlug - The slug of the target collection.
@param collectionOptions - Per-collection auditing options.
@param pluginOptions - Global plugin options.
@returns A {@link CollectionAfterChangeHook} function.
*/
export function createAuditAfterChangeHook(
  collectionSlug: string,
  options: {
    collectionOptions?: AuditCollectionOptions;
    pluginOptions?: AuditPluginOptions;
  } = {},
): CollectionAfterChangeHook {
  const { collectionOptions = {}, pluginOptions = {} } = options;
  const auditCollectionSlug = pluginOptions.collectionSlug || "audit-logs";
  const usersCollectionSlug = pluginOptions.usersCollectionSlug || "users";
  const isTrackDiff = collectionOptions.trackDiff !== false;
  const isTrackSnapshot = Boolean(collectionOptions.trackSnapshot);

  const mergedExcludeFields = [
    ...(pluginOptions.globalExcludeFields || []),
    ...(collectionOptions.excludeFields || []),
  ];
  const snapshotExcludeFields = [...DEFAULT_SENSITIVE_FIELDS, ...mergedExcludeFields];

  return async ({ doc, previousDoc, operation, req, context }) => {
    // Prevent recursive auditing loops or self-auditing
    if (collectionSlug === auditCollectionSlug || context?.skipAudit) {
      return doc;
    }

    const userEmail = resolveAuditUserEmail(req.user);
    const userRelationshipId = resolveAuditUserRelationshipId(req.user, usersCollectionSlug);

    const changes =
      isTrackDiff && operation === "update"
        ? resolveUpdateAuditDiff(previousDoc, doc, {
            excludeFields: mergedExcludeFields,
            includeFields: collectionOptions.includeFields,
          })
        : undefined;

    if (changes === null) {
      return doc;
    }

    const changedFieldNames = changes ? Object.keys(changes) : [];
    const summary =
      operation === "create"
        ? `Created ${collectionSlug} (${String(doc.id)}) by ${userEmail}`
        : `Updated ${collectionSlug} (${String(doc.id)}) by ${userEmail}${
            changedFieldNames.length > 0 ? ` [${changedFieldNames.join(", ")}]` : ""
          }`;

    const shouldCaptureSnapshot =
      isTrackSnapshot || (operation === "create" && collectionOptions.trackSnapshot !== false);
    const snapshot = shouldCaptureSnapshot
      ? sanitizeSnapshot(doc, snapshotExcludeFields, collectionOptions.includeFields)
      : undefined;

    await recordAuditEntry({
      req,
      context,
      pluginOptions,
      entry: {
        action: operation === "create" ? "create" : "update",
        collectionName: collectionSlug,
        documentId: String(doc.id),
        summary,
        user: userRelationshipId,
        userEmail,
        changes: changes as Record<string, unknown> | undefined,
        snapshot: snapshot as Record<string, unknown> | undefined,
      },
      errorContext: `${operation} audit log for ${collectionSlug}`,
    });

    return doc;
  };
}
