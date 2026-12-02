import type { CollectionAfterChangeHook, CollectionSlug } from "payload";

import type { AuditCollectionOptions, AuditPluginOptions } from "../types";
import { resolveAuditUserEmail, resolveAuditUserRelationshipId } from "../utils/actor";
import { calculateDiff } from "../utils/diff";
import { extractRequestMetadata } from "../utils/metadata";
import { DEFAULT_SENSITIVE_FIELDS, sanitizeData } from "../utils/sanitize";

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
  const isCaptureMetadata = pluginOptions.captureMetadata !== false;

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

    try {
      const user = req.user;
      const userEmail = resolveAuditUserEmail(user);
      const userRelationshipId = resolveAuditUserRelationshipId(user, usersCollectionSlug);

      const diff =
        isTrackDiff && operation === "update"
          ? calculateDiff(previousDoc, doc, {
              excludeFields: mergedExcludeFields,
              includeFields: collectionOptions.includeFields,
            })
          : undefined;

      // If updating and diff tracking is enabled, but no tracked fields changed, skip unnecessary logging
      if (operation === "update" && isTrackDiff && diff && Object.keys(diff).length === 0) {
        return doc;
      }

      const changedFieldNames = diff ? Object.keys(diff) : [];
      const summary =
        operation === "create"
          ? `Created ${collectionSlug} (${String(doc.id)}) by ${userEmail}`
          : `Updated ${collectionSlug} (${String(doc.id)}) by ${userEmail}${
              changedFieldNames.length > 0 ? ` [${changedFieldNames.join(", ")}]` : ""
            }`;

      const shouldCaptureSnapshot =
        isTrackSnapshot || (operation === "create" && collectionOptions.trackSnapshot !== false);
      const snapshot = shouldCaptureSnapshot ? sanitizeData(doc, snapshotExcludeFields) : undefined;

      const metadata = isCaptureMetadata
        ? extractRequestMetadata(req, { resolveClientIp: pluginOptions.resolveClientIp })
        : undefined;

      await req.payload.create({
        collection: auditCollectionSlug as CollectionSlug,
        overrideAccess: true,
        req,
        context: {
          ...context,
          skipAudit: true,
        },
        data: {
          action: operation === "create" ? "create" : "update",
          collectionName: collectionSlug,
          documentId: String(doc.id),
          summary,
          user: userRelationshipId,
          userEmail,
          changes: diff as Record<string, unknown> | undefined,
          snapshot: snapshot as Record<string, unknown> | undefined,
          metadata,
        },
      });
    } catch (error) {
      // Non-blocking fallback to guarantee primary business transactions succeed
      req.payload.logger?.error?.(
        { err: error },
        `[AuditPlugin] Failed to record ${operation} audit log for ${collectionSlug}: ${(error as Error).message}`,
      );
    }

    return doc;
  };
}
