import type { Plugin } from "payload";
import { describe, expectTypeOf, it } from "vitest";

import { auditPlugin, calculateDiff, pruneAuditLogs } from "../src";
import type { AuditAction, AuditDiff, PruneAuditLogsResult } from "../src";

describe("@payload-kit/audit-logs types", () => {
  it("returns a Payload Plugin from auditPlugin", () => {
    const plugin = auditPlugin({
      collections: {
        posts: true,
        users: { excludeFields: ["notes"] },
      },
      access: {
        prune: ({ req }) => Boolean(req.user),
      },
      retention: { days: 90, maxRecords: 50_000 },
    });

    expectTypeOf(plugin).toEqualTypeOf<Plugin>();
  });

  it("exposes typed diff and prune helpers", () => {
    const diff = calculateDiff({ title: "Old" }, { title: "New" });
    expectTypeOf(diff).toEqualTypeOf<AuditDiff>();
    expectTypeOf(pruneAuditLogs).returns.toEqualTypeOf<Promise<PruneAuditLogsResult>>();
    expectTypeOf<"create" | "update" | "delete" | "login" | "logout">().toExtend<AuditAction>();
  });
});
