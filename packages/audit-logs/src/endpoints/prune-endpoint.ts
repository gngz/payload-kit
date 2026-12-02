import type { PayloadHandler } from "payload";
import { z } from "zod";

import type { AuditPluginOptions } from "../types";
import { isDefaultAdminUser } from "../utils/access";
import { pruneAuditLogs } from "../utils/prune";

const pruneBodySchema = z.object({
  days: z.number().int().min(1).max(36_500).optional(),
  maxRecords: z.number().int().min(1).max(1_000_000).optional(),
});

/**
Creates the POST `/prune` endpoint handler for the Audit Logs collection.

@param collectionSlug - Target audit logs collection slug.
@param options - Audit plugin options.
@returns Payload endpoint handler.
*/
export function createPruneAuditLogsHandler(
  collectionSlug: string,
  options: AuditPluginOptions,
): PayloadHandler {
  return async (request) => {
    const usersCollectionSlug = options.usersCollectionSlug || "users";
    const isAllowed = options.access?.prune
      ? await options.access.prune({ req: request })
      : isDefaultAdminUser(request.user, usersCollectionSlug);

    if (!isAllowed) {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }

    let body: z.infer<typeof pruneBodySchema> = {};
    if (typeof request.text === "function") {
      const bodyText = await request.text();
      const rawText = bodyText.trim();
      if (rawText.length > 0) {
        let parsedJson: unknown;
        try {
          parsedJson = JSON.parse(rawText);
        } catch {
          return Response.json({ error: "Invalid JSON body" }, { status: 400 });
        }
        const validation = pruneBodySchema.safeParse(parsedJson);
        if (!validation.success) {
          return Response.json({ error: "Invalid prune parameters" }, { status: 400 });
        }
        body = validation.data;
      }
    } else if (typeof request.json === "function") {
      let rawJson: unknown;
      try {
        rawJson = await request.json();
      } catch (error) {
        if (error instanceof SyntaxError) {
          return Response.json({ error: "Invalid JSON body" }, { status: 400 });
        }
        rawJson = undefined;
      }
      if (rawJson !== undefined) {
        const validation = pruneBodySchema.safeParse(rawJson);
        if (!validation.success) {
          return Response.json({ error: "Invalid prune parameters" }, { status: 400 });
        }
        body = validation.data;
      }
    }

    const result = await pruneAuditLogs({
      payload: request.payload,
      collectionSlug,
      days: body.days ?? options.retention?.days,
      maxRecords: body.maxRecords ?? options.retention?.maxRecords,
      req: request,
    });

    request.payload.logger?.info?.({
      msg: "[AuditPlugin] Manual audit log prune executed",
      collection: collectionSlug,
      actorId: (request.user as { id?: string | number } | null | undefined)?.id,
      actorEmail: (request.user as { email?: string } | null | undefined)?.email,
      deletedCount: result.deletedCount,
      cutoffDate: result.cutoffDate,
    });

    return Response.json(result);
  };
}
