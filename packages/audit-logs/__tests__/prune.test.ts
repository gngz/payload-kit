import type { Payload, PayloadRequest } from "payload";
import { describe, expect, it, vi } from "vitest";

import { pruneAuditLogs } from "../src/utils/prune";

describe("pruneAuditLogs", () => {
  it("should delete records older than the cutoff date when days are specified", async () => {
    const deleteMock = vi.fn().mockResolvedValue({
      docs: [{ id: "log-1" }, { id: "log-2" }],
    });

    const mockPayload = {
      delete: deleteMock,
    } as unknown as Payload;

    const result = await pruneAuditLogs({
      payload: mockPayload,
      days: 30,
    });

    expect(deleteMock).toHaveBeenCalledTimes(1);
    const deleteArguments = deleteMock.mock.calls[0][0];

    expect(deleteArguments.collection).toBe("audit-logs");
    expect(deleteArguments.overrideAccess).toBe(true);
    expect(deleteArguments.where.createdAt.less_than).toBeDefined();

    expect(result.deletedCount).toBe(2);
    expect(result.cutoffDate).toBeDefined();
    expect(result.prunedAt).toBeDefined();
  });

  it("should enforce maxRecords by deleting oldest excess records", async () => {
    const countMock = vi.fn().mockResolvedValue({ totalDocs: 120 });
    const findMock = vi.fn().mockResolvedValue({
      docs: [{ id: "old-1" }, { id: "old-2" }],
    });
    const deleteMock = vi.fn().mockResolvedValue({
      docs: [{ id: "old-1" }, { id: "old-2" }],
    });

    const mockPayload = {
      count: countMock,
      find: findMock,
      delete: deleteMock,
    } as unknown as Payload;

    const result = await pruneAuditLogs({
      payload: mockPayload,
      maxRecords: 100,
    });

    expect(countMock).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "audit-logs", overrideAccess: true }),
    );
    expect(findMock).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "audit-logs",
        limit: 20,
        sort: "createdAt",
      }),
    );
    expect(deleteMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ["old-1", "old-2"] } },
      }),
    );
    expect(result.deletedCount).toBe(2);
  });

  it("should safely thread req through operations", async () => {
    const deleteMock = vi.fn().mockResolvedValue({ docs: [] });
    const mockPayload = { delete: deleteMock } as unknown as Payload;
    const mockRequest = { user: { id: "admin" } } as unknown as PayloadRequest;

    await pruneAuditLogs({
      payload: mockPayload,
      days: 60,
      req: mockRequest,
    });

    expect(deleteMock).toHaveBeenCalledWith(expect.objectContaining({ req: mockRequest }));
  });

  it("should ignore non-finite days and safely clamp extremely large days", async () => {
    const deleteMock = vi.fn().mockResolvedValue({ docs: [] });
    const mockPayload = { delete: deleteMock } as unknown as Payload;

    const nonFiniteResult = await pruneAuditLogs({
      payload: mockPayload,
      days: NaN,
    });
    expect(deleteMock).not.toHaveBeenCalled();
    expect(nonFiniteResult.cutoffDate).toBeUndefined();

    const clampedResult = await pruneAuditLogs({
      payload: mockPayload,
      days: 1e12,
    });
    expect(deleteMock).toHaveBeenCalledTimes(1);
    expect(clampedResult.cutoffDate).toBeDefined();
  });
});
