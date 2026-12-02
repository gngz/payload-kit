import type { GlobalAfterChangeHook } from "payload";

import type { AuditCollectionOptions, AuditPluginOptions } from "../types";
import { resolveAuditUserEmail, resolveAuditUserRelationshipId } from "../utils/actor";
import { resolveUpdateAuditDiff } from "../utils/diff";
import { DEFAULT_SENSITIVE_FIELDS, sanitizeSnapshot } from "../utils/sanitize";
import { recordAuditEntry } from "../utils/writer";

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
  const usersCollectionSlug = pluginOptions.usersCollectionSlug || "users";
  const isTrackDiff = globalOptions.trackDiff !== false;
  const isTrackSnapshot = Boolean(globalOptions.trackSnapshot);

  const mergedExcludeFields = [
    ...(pluginOptions.globalExcludeFields || []),
    ...(globalOptions.excludeFields || []),
  ];
  const snapshotExcludeFields = [...DEFAULT_SENSITIVE_FIELDS, ...mergedExcludeFields];

  return async ({ doc, previousDoc, req, context }) => {
    if (context?.skipAudit) {
      return doc;
    }

    const userEmail = resolveAuditUserEmail(req.user);
    const userRelationshipId = resolveAuditUserRelationshipId(req.user, usersCollectionSlug);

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

    await recordAuditEntry({
      req,
      context,
      pluginOptions,
      entry: {
        action: "update",
        collectionName: `global:${globalSlug}`,
        documentId: globalSlug,
        summary,
        user: userRelationshipId,
        userEmail,
        changes: changes as Record<string, unknown> | undefined,
        snapshot: snapshot as Record<string, unknown> | undefined,
      },
      errorContext: `global audit log for ${globalSlug}`,
    });

    return doc;
  };
}
