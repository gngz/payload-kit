import type { CollectionSlug, PayloadRequest, RequestContext } from "payload";

import type { AuditPluginOptions } from "../types";
import { extractRequestMetadata } from "./metadata";

export interface RecordAuditEntryParams {
  req: PayloadRequest;
  context?: RequestContext;
  pluginOptions: AuditPluginOptions;
  entry: {
    action: "create" | "update" | "delete" | "login" | "logout";
    collectionName: string;
    documentId: string;
    summary: string;
    user: string | number | undefined;
    userEmail: string;
    changes?: Record<string, unknown>;
    snapshot?: Record<string, unknown>;
  };
  errorContext: string;
}

/**
Persists a single audit log entry with recursion protection (`skipAudit: true`),
optional request metadata capture, and a non-blocking error boundary so primary
business operations never fail due to audit logging errors.
*/
export async function recordAuditEntry({
  req,
  context,
  pluginOptions,
  entry,
  errorContext,
}: RecordAuditEntryParams): Promise<void> {
  const auditCollectionSlug = pluginOptions.collectionSlug || "audit-logs";
  const isCaptureMetadata = pluginOptions.captureMetadata !== false;

  try {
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
        ...entry,
        metadata,
      },
    });
  } catch (error) {
    req.payload.logger?.error?.(
      { err: error },
      `[AuditPlugin] Failed to record ${errorContext}: ${(error as Error).message}`,
    );
  }
}
