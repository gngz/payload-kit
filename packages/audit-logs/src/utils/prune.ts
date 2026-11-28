import type { CollectionSlug, Payload, PayloadRequest } from "payload";

/**
Arguments for the audit log pruning operation.
*/
export interface PruneAuditLogsArguments {
  /**
  The Payload CMS instance.
  */
  payload: Payload;
  /**
  Slug of the audit logs collection. Defaults to `"audit-logs"`.
  */
  collectionSlug?: string;
  /**
  Maximum age in days before an audit record is eligible for pruning.
  */
  days?: number;
  /**
  Maximum number of records to retain in the collection.
  */
  maxRecords?: number;
  /**
  Optional PayloadRequest context for transaction safety.
  */
  req?: PayloadRequest;
}

/**
Result details returned by the pruning operation.
*/
export interface PruneAuditLogsResult {
  /**
  Total number of audit logs deleted.
  */
  deletedCount: number;
  /**
  ISO string of the cutoff timestamp used for age-based pruning, if applicable.
  */
  cutoffDate?: string;
  /**
  Timestamp when the pruning operation completed.
  */
  prunedAt: string;
}

/**
Prunes historical audit logs based on age retention (days) and/or maximum record count limits.

@param arguments_ - Configuration arguments controlling the pruning execution.
@returns Details on deleted records and timestamps.
*/
export async function pruneAuditLogs(
  arguments_: PruneAuditLogsArguments,
): Promise<PruneAuditLogsResult> {
  const { payload, collectionSlug = "audit-logs", days, maxRecords, req } = arguments_;

  let totalDeleted = 0;
  let cutoffDateString: string | undefined;

  // 1. Age-based pruning
  if (typeof days === "number" && Number.isFinite(days) && days > 0) {
    const clampedDays = Math.min(days, 36_500);
    const cutoffTimestamp = Date.now() - clampedDays * 24 * 60 * 60 * 1000;
    const cutoffDate = new Date(cutoffTimestamp);
    if (!Number.isNaN(cutoffDate.getTime())) {
      cutoffDateString = cutoffDate.toISOString();

      const deletionResult = await payload.delete({
        collection: collectionSlug as CollectionSlug,
        where: {
          createdAt: {
            less_than: cutoffDateString,
          },
        },
        overrideAccess: true,
        req,
      });

      totalDeleted += Array.isArray(deletionResult.docs) ? deletionResult.docs.length : 0;
    }
  }

  // 2. Count-based pruning (cap total records)
  if (typeof maxRecords === "number" && Number.isFinite(maxRecords) && maxRecords > 0) {
    const countResult = await payload.count({
      collection: collectionSlug as CollectionSlug,
      overrideAccess: true,
      req,
    });

    let remainingExcess = countResult.totalDocs - maxRecords;

    while (remainingExcess > 0) {
      const batchSize = Math.min(remainingExcess, 1000);
      const oldestDocumentsResult = await payload.find({
        collection: collectionSlug as CollectionSlug,
        overrideAccess: true,
        req,
        depth: 0,
        sort: "createdAt",
        limit: batchSize,
      });

      if (oldestDocumentsResult.docs.length === 0) {
        break;
      }

      const idsToDelete = oldestDocumentsResult.docs.map((document_) => document_.id);
      const excessDeleteResult = await payload.delete({
        collection: collectionSlug as CollectionSlug,
        where: {
          id: {
            in: idsToDelete,
          },
        },
        overrideAccess: true,
        req,
      });

      const deletedInBatch = Array.isArray(excessDeleteResult.docs)
        ? excessDeleteResult.docs.length
        : 0;
      totalDeleted += deletedInBatch;
      if (deletedInBatch === 0 || oldestDocumentsResult.docs.length < batchSize) {
        break;
      }
      remainingExcess -= deletedInBatch;
    }
  }

  return {
    deletedCount: totalDeleted,
    cutoffDate: cutoffDateString,
    prunedAt: new Date().toISOString(),
  };
}
