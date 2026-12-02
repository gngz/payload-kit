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
    if (request.json) {
      try {
        const rawJson: unknown = await request.json();
        const validation = pruneBodySchema.safeParse(rawJson);
        if (!validation.success) {
          return Response.json({ error: "Invalid prune parameters" }, { status: 400 });
        }
        body = validation.data;
      } catch {
        // Empty request body falls back to plugin retention defaults
      }
    }

    const result = await pruneAuditLogs({
      payload: request.payload,
      collectionSlug,
      days: body.days ?? options.retention?.days,
      maxRecords: body.maxRecords ?? options.retention?.maxRecords,
      req: request,
    });

    return Response.json(result);
  };
}
