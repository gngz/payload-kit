import type { CollectionConfig } from "payload";
import { afterEach, describe, expect, it } from "vitest";

import {
  createTestPayload,
  type TestPayloadContext,
} from "../../../internal/test-utils/src/index.js";
import {
  createRbac,
  createRoleField,
  or,
  readOnlyField,
  requireAuth,
  resetRbacConfig,
} from "../src/index.js";

const RBAC_OPTIONS = {
  roles: {
    admin: { capabilities: ["*"] as const, label: "Admin" },
    editor: { capabilities: ["posts:*"] as const, label: "Editor" },
    moderator: { capabilities: ["posts:update", "posts:delete"] as const, label: "Moderator" },
    author: { capabilities: ["posts:create", "posts:read"] as const, label: "Author" },
    viewer: { capabilities: ["posts:read"] as const, label: "Viewer" },
  },
  defaultRole: "viewer" as const,
  superAdminRole: "admin" as const,
};

function buildCollections() {
  const rbac = createRbac(RBAC_OPTIONS);

  const usersCollection: CollectionConfig = {
    slug: "users",
    auth: true,
    access: {
      read: requireAuth(),
      update: requireAuth(),
    },
    fields: [
      createRoleField(RBAC_OPTIONS),
      {
        name: "displayName",
        type: "text",
      },
    ],
  };

  const postsCollection: CollectionConfig = {
    slug: "posts",
    access: {
      create: rbac.requireCapability("posts:create"),
      read: or(rbac.requireCapability("posts:read"), ({ req }) =>
        req.user ? { ownerEmail: { equals: String(req.user.email) } } : false,
      ),
      update: or(rbac.requireCapability("posts:update"), ({ req }) =>
        req.user ? { ownerEmail: { equals: String(req.user.email) } } : false,
      ),
      delete: rbac.requireCapability("posts:delete"),
    },
    fields: [
      {
        name: "title",
        type: "text",
        required: true,
      },
      {
        name: "ownerEmail",
        type: "text",
        required: true,
      },
      {
        name: "internalNote",
        type: "text",
        access: {
          read: rbac.requireFieldCapability("posts:delete"),
          update: rbac.requireFieldCapability("posts:delete"),
        },
      },
      {
        name: "immutableCode",
        type: "text",
        access: readOnlyField(),
      },
    ],
  };

  return { rbac, usersCollection, postsCollection };
}

describe("@payload-kit/rbac integration", () => {
  const contexts: TestPayloadContext[] = [];

  afterEach(async () => {
    while (contexts.length > 0) {
      const ctx = contexts.pop();
      if (ctx) {
        await ctx.cleanup();
      }
    }
    resetRbacConfig();
  });

  it("enforces collection-level roles, wildcard capabilities, and Where combinators", async () => {
    const { rbac, usersCollection, postsCollection } = buildCollections();
    const ctx = await createTestPayload({
      collections: [usersCollection, postsCollection],
      plugins: [rbac.plugin()],
    });
    contexts.push(ctx);

    const [admin, editor, author, viewer] = await Promise.all([
      ctx.payload.create({
        collection: "users",
        data: { email: "admin@example.com", password: "Password123!", role: "admin" },
      }),
      ctx.payload.create({
        collection: "users",
        data: { email: "editor@example.com", password: "Password123!", role: "editor" },
      }),
      ctx.payload.create({
        collection: "users",
        data: { email: "author@example.com", password: "Password123!", role: "author" },
      }),
      ctx.payload.create({
        collection: "users",
        data: { email: "viewer@example.com", password: "Password123!", role: "viewer" },
      }),
    ]);

    // Anonymous cannot create or read
    await expect(
      ctx.payload.create({
        collection: "posts",
        overrideAccess: false,
        data: { title: "Anon", ownerEmail: "anon@example.com" },
      }),
    ).rejects.toThrow();

    // Viewer cannot create
    await expect(
      ctx.payload.create({
        collection: "posts",
        overrideAccess: false,
        user: viewer,
        data: { title: "Viewer Post", ownerEmail: "viewer@example.com" },
      }),
    ).rejects.toThrow();

    // Author can create
    const authorPost = await ctx.payload.create({
      collection: "posts",
      overrideAccess: false,
      user: author,
      data: { title: "Author Post", ownerEmail: "author@example.com" },
    });
    expect(authorPost.title).toBe("Author Post");

    const adminPost = await ctx.payload.create({
      collection: "posts",
      overrideAccess: false,
      user: admin,
      data: { title: "Admin Post", ownerEmail: "admin@example.com" },
    });

    // Author can update own post via Where combinator, but cannot update admin's post
    const updatedOwn = await ctx.payload.update({
      collection: "posts",
      id: authorPost.id,
      overrideAccess: false,
      user: author,
      data: { title: "Author Updated" },
    });
    expect(updatedOwn.title).toBe("Author Updated");

    await expect(
      ctx.payload.update({
        collection: "posts",
        id: adminPost.id,
        overrideAccess: false,
        user: author,
        data: { title: "Hijacked" },
      }),
    ).rejects.toThrow();

    // Author cannot delete, but editor (wildcard posts:*) can delete
    await expect(
      ctx.payload.delete({
        collection: "posts",
        id: authorPost.id,
        overrideAccess: false,
        user: author,
      }),
    ).rejects.toThrow();

    await ctx.payload.delete({
      collection: "posts",
      id: authorPost.id,
      overrideAccess: false,
      user: editor,
    });

    const remaining = await ctx.payload.count({ collection: "posts" });
    expect(remaining.totalDocs).toBe(1);
  });

  it("prevents role escalation via createRoleField and enforces field-level guards", async () => {
    const { rbac, usersCollection, postsCollection } = buildCollections();
    const ctx = await createTestPayload({
      collections: [usersCollection, postsCollection],
      plugins: [rbac.plugin()],
    });
    contexts.push(ctx);

    const [admin, viewer] = await Promise.all([
      ctx.payload.create({
        collection: "users",
        data: { email: "admin@example.com", password: "Password123!", role: "admin" },
      }),
      ctx.payload.create({
        collection: "users",
        data: { email: "viewer@example.com", password: "Password123!", role: "viewer" },
      }),
    ]);

    // Viewer tries to escalate their own role to admin -> Payload silently strips the protected field
    const selfUpdated = await ctx.payload.update({
      collection: "users",
      id: viewer.id,
      overrideAccess: false,
      user: viewer,
      data: {
        displayName: "Regular Viewer",
        role: "admin",
      },
    });
    expect(selfUpdated.displayName).toBe("Regular Viewer");
    expect(selfUpdated.role).toBe("viewer");

    // Super admin CAN promote the viewer
    const promoted = await ctx.payload.update({
      collection: "users",
      id: viewer.id,
      overrideAccess: false,
      user: admin,
      data: { role: "editor" },
    });
    expect(promoted.role).toBe("editor");

    // Field-level read/write guards on posts
    const post = await ctx.payload.create({
      collection: "posts",
      data: {
        title: "Guarded",
        ownerEmail: "admin@example.com",
        internalNote: "Secret note",
        immutableCode: "CODE-001",
      },
    });

    const viewerRead = await ctx.payload.findByID({
      collection: "posts",
      id: post.id,
      overrideAccess: false,
      user: viewer,
    });
    expect(viewerRead.internalNote).toBeUndefined();
    expect(viewerRead.immutableCode).toBe("CODE-001");

    const adminUpdate = await ctx.payload.update({
      collection: "posts",
      id: post.id,
      overrideAccess: false,
      user: admin,
      data: { immutableCode: "CODE-999" },
    });
    expect(adminUpdate.immutableCode).toBe("CODE-001");
  });
});
