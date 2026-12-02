import type { Plugin } from "payload";
import { describe, expectTypeOf, it } from "vitest";

import { auditPlugin, calculateDiff, clientIpResolvers, pruneAuditLogs } from "../src";
import type { AuditAction, AuditClientIpResolver, AuditDiff, PruneAuditLogsResult } from "../src";

describe("@payload-kit/audit-logs types", () => {
  it("returns a Payload Plugin from auditPlugin", () => {
    const plugin = auditPlugin({
      collections: {
        posts: true,
        users: { excludeFields: ["notes"] },
      },
      resolveClientIp: clientIpResolvers.cloudflare,
      access: {
        prune: ({ req }) => Boolean(req.user),
      },
      retention: { days: 90, maxRecords: 50_000 },
    });

    expectTypeOf(plugin).toEqualTypeOf<Plugin>();
    expectTypeOf(
      clientIpResolvers.forwardedFor({ trustedHops: 2 }),
    ).toEqualTypeOf<AuditClientIpResolver>();
  });

  it("exposes typed diff and prune helpers", () => {
    const diff = calculateDiff({ title: "Old" }, { title: "New" });
    expectTypeOf(diff).toEqualTypeOf<AuditDiff>();
    expectTypeOf(pruneAuditLogs).returns.toEqualTypeOf<Promise<PruneAuditLogsResult>>();
    expectTypeOf<"create" | "update" | "delete" | "login" | "logout">().toExtend<AuditAction>();
  });
});
