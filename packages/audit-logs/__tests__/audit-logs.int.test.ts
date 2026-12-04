import type { CollectionConfig, GlobalConfig } from "payload";
import { afterEach, describe, expect, it } from "vitest";

import {
  createTestPayload,
  executeSql,
  type TestPayloadContext,
} from "../../../internal/test-utils/src/index.js";
import { auditPlugin, pruneAuditLogs } from "../src/index.js";

const USERS_COLLECTION: CollectionConfig = {
  slug: "users",
  auth: true,
  fields: [
    {
      name: "apiSecret",
      type: "text",
    },
  ],
};

const ARTICLES_COLLECTION: CollectionConfig = {
  slug: "articles",
  fields: [
    {
      name: "title",
      type: "text",
      required: true,
    },
    {
      name: "status",
      type: "text",
      defaultValue: "draft",
    },
  ],
};

const SITE_SETTINGS_GLOBAL: GlobalConfig = {
  slug: "site-settings",
  fields: [
    {
      name: "siteName",
      type: "text",
      defaultValue: "Initial",
    },
  ],
};

describe("@payload-kit/audit-logs integration", () => {
  const contexts: TestPayloadContext[] = [];

  afterEach(async () => {
    while (contexts.length > 0) {
      const ctx = contexts.pop();
      if (ctx) {
        await ctx.cleanup();
      }
    }
  });

  it("records create, update (with diff), delete, global update, and login events", async () => {
    const ctx = await createTestPayload({
      collections: [USERS_COLLECTION, ARTICLES_COLLECTION],
      globals: [SITE_SETTINGS_GLOBAL],
      plugins: [
        auditPlugin({
          collections: {
            users: { trackDiff: true, excludeFields: ["apiSecret"] },
            articles: { trackDiff: true },
          },
          globals: {
            "site-settings": { trackDiff: true },
          },
        }),
      ],
    });
    contexts.push(ctx);

    const user = await ctx.payload.create({
      collection: "users",
      data: {
        email: "auditor@example.com",
        password: "Password123!",
        apiSecret: "top-secret-token",
      },
    });

    await ctx.payload.login({
      collection: "users",
      data: {
        email: "auditor@example.com",
        password: "Password123!",
      },
    });

    const article = await ctx.payload.create({
      collection: "articles",
      data: { title: "First Draft", status: "draft" },
    });

    await ctx.payload.update({
      collection: "articles",
      id: article.id,
      data: { title: "Published Title", status: "published" },
    });

    await ctx.payload.delete({
      collection: "articles",
      id: article.id,
    });

    await ctx.payload.updateGlobal({
      slug: "site-settings",
      data: { siteName: "Payload Kit" },
    });

    const logs = await ctx.payload.find({
      collection: "audit-logs",
      depth: 0,
      limit: 50,
      sort: "createdAt",
    });

    const actions = logs.docs.map((doc) => `${doc.collectionName}:${doc.action}`);
    expect(actions).toContain("users:create");
    expect(actions).toContain("users:login");
    expect(actions).toContain("articles:create");
    expect(actions).toContain("articles:update");
    expect(actions).toContain("articles:delete");
    expect(actions).toContain("global:site-settings:update");

    // Verify diff recorded on article update
    const articleUpdateLog = logs.docs.find(
      (doc) => doc.collectionName === "articles" && doc.action === "update",
    );
    expect(articleUpdateLog?.changes).toMatchObject({
      title: { before: "First Draft", after: "Published Title" },
      status: { before: "draft", after: "published" },
    });

    // Verify sensitive fields are never stored in plaintext
    const serialized = JSON.stringify(logs.docs);
    expect(serialized).not.toContain("Password123!");
    expect(serialized).not.toContain("top-secret-token");

    // Verify immutability when overrideAccess is false
    const firstLog = logs.docs[0];
    expect(firstLog).toBeDefined();
    await expect(
      ctx.payload.update({
        collection: "audit-logs",
        id: firstLog!.id,
        overrideAccess: false,
        user,
        data: { action: "delete" },
      }),
    ).rejects.toThrow();

    await expect(
      ctx.payload.delete({
        collection: "audit-logs",
        id: firstLog!.id,
        overrideAccess: false,
        user,
      }),
    ).rejects.toThrow();
  });

  it("prunes expired audit logs while keeping recent ones", async () => {
    const ctx = await createTestPayload({
      collections: [ARTICLES_COLLECTION],
      plugins: [auditPlugin({ collections: ["articles"] })],
    });
    contexts.push(ctx);

    const oldDate = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString();
    const recentDate = new Date().toISOString();

    await ctx.payload.create({
      collection: "audit-logs",
      data: {
        action: "create",
        collectionName: "articles",
        documentId: "old-1",
        summary: "Created old article",
        timestamp: oldDate,
      },
    });

    await ctx.payload.create({
      collection: "audit-logs",
      data: {
        action: "create",
        collectionName: "articles",
        documentId: "recent-1",
        summary: "Created recent article",
        timestamp: recentDate,
      },
    });

    const result = await pruneAuditLogs({
      payload: ctx.payload,
      maxRecords: 1,
    });

    expect(result.deletedCount).toBe(1);

    const remaining = await ctx.payload.find({ collection: "audit-logs" });
    expect(remaining.totalDocs).toBe(1);
    expect(remaining.docs[0]?.documentId).toBe("recent-1");
  });

  it("prunes audit logs older than the configured days threshold", async () => {
    const ctx = await createTestPayload({
      collections: [ARTICLES_COLLECTION],
      plugins: [auditPlugin({ collections: ["articles"] })],
    });
    contexts.push(ctx);

    await ctx.payload.create({
      collection: "audit-logs",
      data: {
        action: "create",
        collectionName: "articles",
        documentId: "old-by-age",
        summary: "Old entry",
      },
    });

    await ctx.payload.create({
      collection: "audit-logs",
      data: {
        action: "create",
        collectionName: "articles",
        documentId: "fresh-by-age",
        summary: "Fresh entry",
      },
    });

    // Backdate the first record's created_at directly in PostgreSQL
    await executeSql(
      ctx.connectionString,
      "UPDATE audit_logs SET created_at = NOW() - INTERVAL '45 days' WHERE document_id = $1",
      ["old-by-age"],
    );

    const result = await pruneAuditLogs({
      payload: ctx.payload,
      days: 30,
    });

    expect(result.deletedCount).toBe(1);

    const remaining = await ctx.payload.find({ collection: "audit-logs" });
    expect(remaining.totalDocs).toBe(1);
    expect(remaining.docs[0]?.documentId).toBe("fresh-by-age");
  });
});
