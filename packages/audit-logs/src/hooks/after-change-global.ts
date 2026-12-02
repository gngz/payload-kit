import type { CollectionSlug, GlobalAfterChangeHook } from "payload";

import type { AuditCollectionOptions, AuditPluginOptions } from "../types";
import { resolveAuditUserEmail, resolveAuditUserRelationshipId } from "../utils/actor";
import { calculateDiff } from "../utils/diff";
import { extractRequestMetadata } from "../utils/metadata";
import { DEFAULT_SENSITIVE_FIELDS, sanitizeData } from "../utils/sanitize";

/**
Creates an `afterChange` hook for a Payload global configuration to track global setting modifications.

@param globalSlug - The slug of the target global (e.g. `site-settings`).
@param globalOptions - Per-global auditing options.
@param pluginOptions - Global plugin options.
@returns A {@link GlobalAfterChangeHook} function.
*/
export function createAuditGlobalAfterChangeHook(
  globalSlug: string,
  options: {
    globalOptions?: AuditCollectionOptions;
    pluginOptions?: AuditPluginOptions;
  } = {},
): GlobalAfterChangeHook {
  const { globalOptions = {}, pluginOptions = {} } = options;
  const auditCollectionSlug = pluginOptions.collectionSlug || "audit-logs";
  const usersCollectionSlug = pluginOptions.usersCollectionSlug || "users";
  const isTrackDiff = globalOptions.trackDiff !== false;
  const isTrackSnapshot = Boolean(globalOptions.trackSnapshot);
  const isCaptureMetadata = pluginOptions.captureMetadata !== false;

  const mergedExcludeFields = [
    ...(pluginOptions.globalExcludeFields || []),
    ...(globalOptions.excludeFields || []),
  ];
  const snapshotExcludeFields = [...DEFAULT_SENSITIVE_FIELDS, ...mergedExcludeFields];

  return async ({ doc, previousDoc, req, context }) => {
    if (context?.skipAudit) {
      return doc;
    }

    try {
      const user = req.user;
      const userEmail = resolveAuditUserEmail(user);
      const userRelationshipId = resolveAuditUserRelationshipId(user, usersCollectionSlug);

      const diff = isTrackDiff
        ? calculateDiff(previousDoc, doc, {
            excludeFields: mergedExcludeFields,
            includeFields: globalOptions.includeFields,
          })
        : undefined;

      // Skip logging if diff tracking is enabled but nothing changed
      if (isTrackDiff && diff && Object.keys(diff).length === 0) {
        return doc;
      }

      const changedFieldNames = diff ? Object.keys(diff) : [];
      const summary = `Updated global settings '${globalSlug}' by ${userEmail}${
        changedFieldNames.length > 0 ? ` [${changedFieldNames.join(", ")}]` : ""
      }`;

      const snapshot = isTrackSnapshot ? sanitizeData(doc, snapshotExcludeFields) : undefined;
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
          action: "update",
          collectionName: `global:${globalSlug}`,
          documentId: globalSlug,
          summary,
          user: userRelationshipId,
          userEmail,
          changes: diff as Record<string, unknown> | undefined,
          snapshot: snapshot as Record<string, unknown> | undefined,
          metadata,
        },
      });
    } catch (error) {
      req.payload.logger?.error?.(
        { err: error },
        `[AuditPlugin] Failed to record global audit log for ${globalSlug}: ${(error as Error).message}`,
      );
    }

    return doc;
  };
}
