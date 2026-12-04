import type { CollectionConfig } from "payload";
import { afterEach, describe, expect, it } from "vitest";

import { auditPlugin } from "../../../packages/audit-logs/src/index.js";
import { languagePtPtPlugin } from "../../../packages/language-pt-pt/src/index.js";
import { oidcPlugin } from "../../../packages/oidc/src/index.js";
import { passwordPolicyPlugin } from "../../../packages/password-policy/src/index.js";
import { createRbac, createRoleField, resetRbacConfig } from "../../../packages/rbac/src/index.js";
import { createTestPayload, type TestPayloadContext } from "../src/index.js";

const RBAC_OPTIONS = {
  roles: {
    admin: { capabilities: ["*"] as const, label: "Administrador" },
    editor: {
      capabilities: ["posts:create", "posts:read", "posts:update"] as const,
      label: "Editor",
    },
    viewer: { capabilities: ["posts:read"] as const, label: "Leitor" },
  },
  defaultRole: "viewer" as const,
  superAdminRole: "admin" as const,
};

describe("payload-kit full-stack plugin composition integration", () => {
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

  it("composes rbac, password-policy, audit-logs, oidc, and language-pt-pt cleanly", async () => {
    const rbac = createRbac(RBAC_OPTIONS);

    const usersCollection: CollectionConfig = {
      slug: "users",
      auth: true,
      fields: [createRoleField(RBAC_OPTIONS)],
    };

    const postsCollection: CollectionConfig = {
      slug: "posts",
      access: {
        create: rbac.requireCapability("posts:create"),
        read: rbac.requireCapability("posts:read"),
        update: rbac.requireCapability("posts:update"),
        delete: rbac.requireRole("admin"),
      },
      fields: [{ name: "title", type: "text", required: true }],
    };

    const ctx = await createTestPayload({
      collections: [usersCollection, postsCollection],
      plugins: [
        rbac.plugin(),
        passwordPolicyPlugin(),
        auditPlugin({
          collections: {
            users: { trackDiff: true },
            posts: { trackDiff: true },
          },
        }),
        oidcPlugin({
          issuer: "https://idp.example.com",
          clientId: "payload-kit-client",
          clientSecret: "payload-kit-secret",
          redirectUri: "http://localhost:3000/api/auth/oidc/callback",
        }),
        languagePtPtPlugin(),
      ],
    });
    contexts.push(ctx);

    // 1. PT-PT i18n is active
    expect(ctx.payload.config.i18n.supportedLanguages.pt?.translations?.general?.save).toBe(
      "Guardar",
    );

    // 2. Password policy rejects weak password on users
    await expect(
      ctx.payload.create({
        collection: "users",
        data: { email: "editor@example.com", password: "weak", role: "editor" },
      }),
    ).rejects.toThrow();

    // 3. Strong password succeeds and is audited without leaking password
    const editor = await ctx.payload.create({
      collection: "users",
      data: { email: "editor@example.com", password: "K9#mP2!vQ8$xL4@n", role: "editor" },
    });

    // 4. RBAC allows editor to create a post, blocks delete
    const post = await ctx.payload.create({
      collection: "posts",
      overrideAccess: false,
      user: editor,
      data: { title: "Composed Post" },
    });
    expect(post.title).toBe("Composed Post");

    await expect(
      ctx.payload.delete({
        collection: "posts",
        id: post.id,
        overrideAccess: false,
        user: editor,
      }),
    ).rejects.toThrow();

    // 5. Audit logs recorded both users:create and posts:create with redacted secrets
    const logs = await ctx.payload.find({ collection: "audit-logs", limit: 20 });
    const actions = logs.docs.map((doc) => `${doc.collectionName}:${doc.action}`);
    expect(actions).toContain("users:create");
    expect(actions).toContain("posts:create");
    expect(JSON.stringify(logs.docs)).not.toContain("K9#mP2!vQ8$xL4@n");
  });
});
