import type { PayloadRequest } from "payload";
import { describe, expect, it, vi } from "vitest";

import { createPruneAuditLogsTask } from "../src/tasks/prune-task";

describe("createPruneAuditLogsTask", () => {
  it("should generate a TaskConfig with valid default properties and schema", () => {
    const task = createPruneAuditLogsTask({
      retention: {
        days: 45,
        maxRecords: 5000,
      },
    });

    expect(task.slug).toBe("pruneAuditLogs");
    expect(task.label).toBe("Prune Audit Logs");
    expect(task.inputSchema).toBeDefined();
    expect(task.outputSchema).toBeDefined();
    expect(task.retries).toBe(1);
  });

  it("should configure custom task slug and cron schedule when provided", () => {
    const task = createPruneAuditLogsTask({
      retention: {
        job: {
          taskSlug: "customPrune",
          cron: "0 3 * * *",
          retries: 3,
        },
      },
    });

    expect(task.slug).toBe("customPrune");
    expect(task.retries).toBe(3);
    expect(task.schedule).toEqual([{ cron: "0 3 * * *", queue: "default" }]);
  });

  it("should execute pruneAuditLogs from handler and return structured output", async () => {
    const task = createPruneAuditLogsTask({
      retention: { days: 30 },
    });

    const deleteMock = vi.fn().mockResolvedValue({
      docs: [{ id: "doc-1" }],
    });

    const mockRequest = {
      payload: {
        delete: deleteMock,
      },
    } as unknown as PayloadRequest;

    const handler = typeof task.handler === "function" ? task.handler : undefined;
    expect(handler).toBeDefined();

    if (!handler) {
      return;
    }

    const result = await handler({
      input: { days: 30 },
      job: {} as never,
      inlineTask: {} as never,
      tasks: {} as never,
      req: mockRequest,
    });

    expect(deleteMock).toHaveBeenCalledTimes(1);
    expect(result).toHaveProperty("output");
    if (!("output" in result) || typeof result.output !== "object" || result.output === null) {
      return;
    }

    const output = result.output as { deletedCount?: number; prunedAt?: string };
    expect(output.deletedCount).toBe(1);
    expect(output.prunedAt).toBeDefined();
  });
});
