import { Client } from "pg";
import { afterEach, describe, expect, it } from "vitest";

import { createTestPayload, getBasePostgresUri, type TestPayloadContext } from "../src/index.js";

const POSTS_COLLECTION = {
  slug: "posts",
  fields: [
    {
      name: "title",
      type: "text" as const,
      required: true,
    },
  ],
};

describe("createTestPayload integration harness", () => {
  const contexts: TestPayloadContext[] = [];

  afterEach(async () => {
    while (contexts.length > 0) {
      const ctx = contexts.pop();
      if (ctx) {
        await ctx.cleanup();
      }
    }
  });

  it("boots a live Payload instance against PostgreSQL and performs CRUD", async () => {
    const ctx = await createTestPayload({
      collections: [POSTS_COLLECTION],
    });
    contexts.push(ctx);

    const created = await ctx.payload.create({
      collection: "posts",
      data: { title: "Hello Testcontainers" },
    });

    expect(created.id).toBeDefined();
    expect(created.title).toBe("Hello Testcontainers");

    const updated = await ctx.payload.update({
      collection: "posts",
      id: created.id,
      data: { title: "Updated Title" },
    });
    expect(updated.title).toBe("Updated Title");

    const found = await ctx.payload.findByID({
      collection: "posts",
      id: created.id,
    });
    expect(found.title).toBe("Updated Title");

    await ctx.payload.delete({
      collection: "posts",
      id: created.id,
    });

    const remaining = await ctx.payload.count({ collection: "posts" });
    expect(remaining.totalDocs).toBe(0);
  });

  it("isolates databases and Payload instances across concurrent contexts", async () => {
    const [first, second] = await Promise.all([
      createTestPayload({ collections: [POSTS_COLLECTION] }),
      createTestPayload({ collections: [POSTS_COLLECTION] }),
    ]);
    contexts.push(first, second);

    expect(first.databaseName).not.toBe(second.databaseName);

    await first.payload.create({
      collection: "posts",
      data: { title: "Only in first DB" },
    });

    const [firstCount, secondCount] = await Promise.all([
      first.payload.count({ collection: "posts" }),
      second.payload.count({ collection: "posts" }),
    ]);

    expect(firstCount.totalDocs).toBe(1);
    expect(secondCount.totalDocs).toBe(0);
  });

  it("drops the temporary PostgreSQL database on cleanup and is idempotent", async () => {
    const ctx = await createTestPayload({
      collections: [POSTS_COLLECTION],
    });
    const { databaseName } = ctx;

    await ctx.cleanup();
    await ctx.cleanup();

    const client = new Client({ connectionString: getBasePostgresUri() });
    await client.connect();
    try {
      const result = await client.query<{ exists: boolean }>(
        "SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = $1) AS exists",
        [databaseName],
      );
      expect(result.rows[0]?.exists).toBe(false);
    } finally {
      await client.end();
    }
  });
});
