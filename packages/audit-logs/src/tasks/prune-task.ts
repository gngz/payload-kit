import type { TaskConfig, TaskType } from "payload";

import type { AuditPluginOptions } from "../types";
import { pruneAuditLogs } from "../utils/prune";

/**
Creates the Payload native TaskConfig for pruning historical audit logs.

@param pluginOptions - Global plugin options providing retention rules and task preferences.
@returns Fully configured {@link TaskConfig} ready to be registered in `config.jobs.tasks`.
*/
export function createPruneAuditLogsTask(pluginOptions: AuditPluginOptions = {}): TaskConfig {
  const collectionSlug = pluginOptions.collectionSlug || "audit-logs";
  const retention = pluginOptions.retention;
  const jobOptions = typeof retention?.job === "object" ? retention.job : {};

  const taskSlug = jobOptions.taskSlug || "pruneAuditLogs";
  const defaultDays = retention?.days ?? 90;
  const defaultMaxRecords = retention?.maxRecords;

  return {
    slug: taskSlug as TaskType,
    label: "Prune Audit Logs",
    inputSchema: [
      {
        name: "days",
        type: "number",
        label: "Retention Days",
        defaultValue: defaultDays,
      },
      {
        name: "maxRecords",
        type: "number",
        label: "Max Records",
        defaultValue: defaultMaxRecords,
      },
    ],
    outputSchema: [
      {
        name: "deletedCount",
        type: "number",
      },
      {
        name: "cutoffDate",
        type: "text",
      },
      {
        name: "prunedAt",
        type: "text",
      },
    ],
    retries: jobOptions.retries ?? 1,
    ...(jobOptions.cron && {
      schedule: [
        {
          cron: jobOptions.cron,
          queue: jobOptions.queue || "default",
        },
      ],
    }),
    handler: async ({ input, req }) => {
      const parsedInput = input as { days?: number; maxRecords?: number } | undefined;
      const days = parsedInput?.days ?? defaultDays;
      const maxRecords = parsedInput?.maxRecords ?? defaultMaxRecords;

      const result = await pruneAuditLogs({
        payload: req.payload,
        collectionSlug,
        days,
        maxRecords,
        req,
      });

      return {
        output: {
          deletedCount: result.deletedCount,
          cutoffDate: result.cutoffDate,
          prunedAt: result.prunedAt,
        },
      };
    },
  };
}
