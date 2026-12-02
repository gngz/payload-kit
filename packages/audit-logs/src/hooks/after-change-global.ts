import type { CollectionSlug, GlobalAfterChangeHook } from "payload";

import type { AuditCollectionOptions, AuditPluginOptions } from "../types";
import { resolveAuditUserEmail, resolveAuditUserRelationshipId } from "../utils/actor";
import { resolveUpdateAuditDiff } from "../utils/diff";
import { extractRequestMetadata } from "../utils/metadata";
import { DEFAULT_SENSITIVE_FIELDS, sanitizeSnapshot } from "../utils/sanitize";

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

      const changes = isTrackDiff
        ? resolveUpdateAuditDiff(previousDoc, doc, {
            excludeFields: mergedExcludeFields,
            includeFields: globalOptions.includeFields,
          })
        : undefined;

      if (changes === null) {
        return doc;
      }

      const changedFieldNames = changes ? Object.keys(changes) : [];
      const summary = `Updated global settings '${globalSlug}' by ${userEmail}${
        changedFieldNames.length > 0 ? ` [${changedFieldNames.join(", ")}]` : ""
      }`;

      const snapshot = isTrackSnapshot
        ? sanitizeSnapshot(doc, snapshotExcludeFields, globalOptions.includeFields)
        : undefined;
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
          changes: changes as Record<string, unknown> | undefined,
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
