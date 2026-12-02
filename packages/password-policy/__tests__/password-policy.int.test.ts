import type { CollectionConfig } from "payload";
import { afterEach, describe, expect, it } from "vitest";

import {
  createTestPayload,
  type TestPayloadContext,
} from "../../../internal/test-utils/src/index.js";
import { createPasswordField, passwordPolicyPlugin } from "../src/index.js";

const STRONG_PASSWORD_A = "K9#mP2!vQ8$xL4@n";
const STRONG_PASSWORD_B = "R7$tW3!zB6#cN9@q";

const USERS_COLLECTION: CollectionConfig = {
  slug: "users",
  auth: true,
  fields: [
    {
      name: "name",
      type: "text",
    },
  ],
};

describe("@payload-kit/password-policy integration", () => {
  const contexts: TestPayloadContext[] = [];

  afterEach(async () => {
    while (contexts.length > 0) {
      const ctx = contexts.pop();
      if (ctx) {
        await ctx.cleanup();
      }
    }
  });

  it("rejects weak passwords on create and allows strong passwords with login", async () => {
    const ctx = await createTestPayload({
      collections: [USERS_COLLECTION],
      plugins: [passwordPolicyPlugin()],
    });
    contexts.push(ctx);

    await expect(
      ctx.payload.create({
        collection: "users",
        data: {
          email: "weak@example.com",
          password: "weak",
        },
      }),
    ).rejects.toThrow();

    const user = await ctx.payload.create({
      collection: "users",
      data: {
        email: "strong@example.com",
        name: "Diogo",
        password: STRONG_PASSWORD_A,
      },
    });
    expect(user.id).toBeDefined();

    const loginResult = await ctx.payload.login({
      collection: "users",
      data: {
        email: "strong@example.com",
        password: STRONG_PASSWORD_A,
      },
    });
    expect(loginResult.token).toBeTruthy();
    expect(loginResult.user?.email).toBe("strong@example.com");
  });

  it("allows updating non-password fields and enforces policy when changing password", async () => {
    const ctx = await createTestPayload({
      collections: [USERS_COLLECTION],
      plugins: [passwordPolicyPlugin()],
    });
    contexts.push(ctx);

    const user = await ctx.payload.create({
      collection: "users",
      data: {
        email: "update@example.com",
        name: "Initial",
        password: STRONG_PASSWORD_A,
      },
    });

    const renamed = await ctx.payload.update({
      collection: "users",
      id: user.id,
      data: {
        name: "Updated Name",
      },
    });
    expect(renamed.name).toBe("Updated Name");

    await expect(
      ctx.payload.update({
        collection: "users",
        id: user.id,
        data: {
          password: "123",
        },
      }),
    ).rejects.toThrow();

    await ctx.payload.update({
      collection: "users",
      id: user.id,
      data: {
        password: STRONG_PASSWORD_B,
      },
    });

    const loginResult = await ctx.payload.login({
      collection: "users",
      data: {
        email: "update@example.com",
        password: STRONG_PASSWORD_B,
      },
    });
    expect(loginResult.token).toBeTruthy();
  });

  it("bypasses password policy when req.context.skipPasswordPolicy is true", async () => {
    const ctx = await createTestPayload({
      collections: [USERS_COLLECTION],
      plugins: [passwordPolicyPlugin()],
    });
    contexts.push(ctx);

    const user = await ctx.payload.create({
      collection: "users",
      context: { skipPasswordPolicy: true },
      data: {
        email: "oidc-provisioned@example.com",
        password: "short",
      },
    });

    expect(user.id).toBeDefined();
  });

  it("enforces custom rules using merged document data and localized error messages", async () => {
    const ctx = await createTestPayload({
      collections: [USERS_COLLECTION],
      plugins: [
        passwordPolicyPlugin({
          defaultLocale: "en",
          passwordRules: [
            {
              check: (password, { data }) => {
                const email = typeof data?.email === "string" ? data.email : "";
                const localPart = email.split("@", 1)[0]?.toLowerCase();
                return !localPart || !password.toLowerCase().includes(localPart);
              },
              messages: {
                en: "Password must not contain your email name.",
                pt: "A palavra-passe não pode conter o seu email.",
              },
            },
          ],
        }),
      ],
    });
    contexts.push(ctx);

    await expect(
      ctx.payload.create({
        collection: "users",
        data: {
          email: "alice@example.com",
          password: "AliceSecretPassword1!",
        },
      }),
    ).rejects.toMatchObject({
      data: {
        errors: [
          {
            path: "password",
            message: "Password must not contain your email name.",
          },
        ],
      },
    });

    const created = await ctx.payload.create({
      collection: "users",
      data: {
        email: "alice@example.com",
        password: STRONG_PASSWORD_A,
      },
    });

    // Updating password without re-sending email still receives originalDoc.email in mergedData
    await expect(
      ctx.payload.update({
        collection: "users",
        id: created.id,
        data: {
          password: "AnotherAlicePassword1!",
        },
      }),
    ).rejects.toMatchObject({
      data: {
        errors: [
          {
            path: "password",
            message: "Password must not contain your email name.",
          },
        ],
      },
    });
  });

  it("scopes enforcement to configured collections only", async () => {
    const adminsCollection: CollectionConfig = {
      slug: "admins",
      auth: true,
      fields: [],
    };
    const membersCollection: CollectionConfig = {
      slug: "members",
      auth: true,
      fields: [],
    };

    const ctx = await createTestPayload({
      collections: [adminsCollection, membersCollection],
      plugins: [passwordPolicyPlugin({ collections: ["admins"] })],
    });
    contexts.push(ctx);

    await expect(
      ctx.payload.create({
        collection: "admins",
        data: {
          email: "admin@example.com",
          password: "weak",
        },
      }),
    ).rejects.toThrow();

    const member = await ctx.payload.create({
      collection: "members",
      data: {
        email: "member@example.com",
        password: "weak",
      },
    });
    expect(member.id).toBeDefined();
  });

  it("enforces policy when createPasswordField is placed inside a tabs layout", async () => {
    const tabbedUsers: CollectionConfig = {
      slug: "users",
      auth: true,
      fields: [
        {
          type: "tabs",
          tabs: [
            {
              label: "Security",
              fields: [createPasswordField()],
            },
          ],
        },
      ],
    };

    const ctx = await createTestPayload({
      collections: [tabbedUsers],
      plugins: [passwordPolicyPlugin()],
    });
    contexts.push(ctx);

    await expect(
      ctx.payload.create({
        collection: "users",
        data: {
          email: "tabbed@example.com",
          password: "weak",
        },
      }),
    ).rejects.toThrow();

    const created = await ctx.payload.create({
      collection: "users",
      data: {
        email: "tabbed@example.com",
        password: STRONG_PASSWORD_A,
      },
    });
    expect(created.id).toBeDefined();
  });
});
