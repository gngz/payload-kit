import type { PayloadHandler } from "payload";

import type { AuditPluginOptions } from "../types";
import { isDefaultAdminUser } from "../utils/access";
import { pruneAuditLogs } from "../utils/prune";

interface PruneBody {
  days?: number;
  maxRecords?: number;
}

function isPositiveBoundedInt(value: unknown, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1 && value <= max;
}

function parsePruneBody(raw: unknown): PruneBody | undefined {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return undefined;
  }

  const record = raw as Record<string, unknown>;
  const days = Object.hasOwn(record, "days") ? record.days : undefined;
  const maxRecords = Object.hasOwn(record, "maxRecords") ? record.maxRecords : undefined;

  if (days !== undefined && !isPositiveBoundedInt(days, 36_500)) {
    return undefined;
  }
  if (maxRecords !== undefined && !isPositiveBoundedInt(maxRecords, 1_000_000)) {
    return undefined;
  }

  return { days, maxRecords };
}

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

    let body: PruneBody = {};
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
        const validated = parsePruneBody(parsedJson);
        if (!validated) {
          return Response.json({ error: "Invalid prune parameters" }, { status: 400 });
        }
        body = validated;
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
        const validated = parsePruneBody(rawJson);
        if (!validated) {
          return Response.json({ error: "Invalid prune parameters" }, { status: 400 });
        }
        body = validated;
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
