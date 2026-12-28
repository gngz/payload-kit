import type { CollectionConfig, Config, Field } from "payload";
import { describe, expect, it, vi } from "vitest";

import {
  COOKIE_VERIFIED_MFA_NAME,
  extendUserCollection,
  resolveTotpPluginOptions,
  signToken,
  TOTP_FIELDS,
  TOTP_GUARD_COMPONENT,
  TOTP_SETUP_VIEW,
  TOTP_VERIFY_VIEW,
  totpPlugin,
} from "../src";

function createBaseConfig(collections: CollectionConfig[] = []): Config {
  return {
    collections,
    globals: [{ slug: "settings", fields: [], access: { read: () => true, update: () => true } }],
    endpoints: [],
  } as unknown as Config;
}

describe("totpPlugin", () => {
  it("returns incoming config untouched when disabled", () => {
    const baseConfig = createBaseConfig([
      { slug: "users", auth: true, fields: [{ name: "email", type: "email" }] },
    ]);
    const result = totpPlugin({ enabled: false })(baseConfig);
    expect(result).toBe(baseConfig);
  });

  it("extends users, registers 6 endpoints, wires Admin UI views/guard, and protects API access", async () => {
    const baseConfig = createBaseConfig([
      { slug: "users", auth: true, fields: [{ name: "email", type: "email" }] },
      {
        slug: "posts",
        fields: [{ name: "title", type: "text" }],
        access: { read: () => true },
      },
    ]);

    const result = totpPlugin({ issuer: "Acme" })(baseConfig) as Config;

    const users = result.collections?.find((collection) => collection.slug === "users");
    const posts = result.collections?.find((collection) => collection.slug === "posts");
    expect(users).toBeDefined();
    expect(posts?.fields).toHaveLength(1);

    const fieldNames = (users?.fields ?? [])
      .filter((field): field is Field & { name: string } => "name" in field)
      .map((field) => field.name);

    expect(fieldNames).toContain(TOTP_FIELDS.accountUi);
    expect(fieldNames).toContain(TOTP_FIELDS.enabled);
    expect(fieldNames).toContain(TOTP_FIELDS.verifiedAt);
    expect(fieldNames).toContain(TOTP_FIELDS.secret);
    expect(fieldNames).toContain(TOTP_FIELDS.backupCodes);
    expect(fieldNames).toContain(TOTP_FIELDS.lastUsedCounter);
    expect(fieldNames).toContain(TOTP_FIELDS.failedAttempts);

    // Private fields deny read/create/update via API
    const secretField = users?.fields.find(
      (field) => "name" in field && field.name === TOTP_FIELDS.secret,
    );
    if (secretField && "access" in secretField && secretField.access) {
      expect(secretField.access.read?.({} as never)).toBe(false);
      expect(secretField.access.create?.({} as never)).toBe(false);
      expect(secretField.access.update?.({} as never)).toBe(false);
    }

    // Admin UI guard (with serverProps) & views registered
    expect(result.admin?.components?.beforeNavLinks).toContainEqual(
      expect.objectContaining({ path: TOTP_GUARD_COMPONENT }),
    );
    expect(result.admin?.components?.views?.totpVerify?.Component).toBe(TOTP_VERIFY_VIEW);
    expect(result.admin?.components?.views?.totpSetup?.Component).toBe(TOTP_SETUP_VIEW);

    // 6 endpoints registered (no custom /totp/login — native /admin/login is used)
    const endpointPaths = (result.endpoints ?? []).map((endpoint) => ({
      method: endpoint.method,
      path: endpoint.path,
    }));
    expect(endpointPaths).toEqual([
      { method: "get", path: "/totp/status" },
      { method: "post", path: "/totp/setup" },
      { method: "post", path: "/totp/verify-setup" },
      { method: "post", path: "/totp/verify" },
      { method: "post", path: "/totp/disable" },
      { method: "post", path: "/totp/backup-codes" },
    ]);

    // Collection & global access guards block unverified TOTP users, scope users.read to self,
    // and avoid DB queries once verified (or cache pending result per request.context).
    const mockPayload = {
      secret: "test-secret-1234567890",
      config: { serverURL: "http://localhost:3000" },
      findByID: vi.fn(async () => ({
        id: "u1",
        email: "alice@example.com",
        totpEnabled: true,
      })),
    };

    const sharedContext: Record<string, unknown> = {};
    const unverifiedRequest = {
      payload: mockPayload,
      headers: new Headers(),
      context: sharedContext,
      user: { id: "u1", collection: "users" },
    };

    const unverifiedAccess = await posts?.access?.read?.({ req: unverifiedRequest } as never);
    expect(unverifiedAccess).toBe(false);

    // Globals are also protected and reuse the cached per-request TOTP check (1 findByID total)
    const settingsGlobal = result.globals?.find((item) => item.slug === "settings");
    expect(await settingsGlobal?.access?.read?.({ req: unverifiedRequest } as never)).toBe(false);
    expect(await settingsGlobal?.access?.update?.({ req: unverifiedRequest } as never)).toBe(false);

    // Auth collection read is scoped to the user's own document while TOTP is pending
    expect(await users?.access?.read?.({ req: unverifiedRequest } as never)).toEqual({
      id: { equals: "u1" },
    });
    expect(mockPayload.findByID).toHaveBeenCalledTimes(1);

    // Verified cookie short-circuits without any DB lookup
    mockPayload.findByID.mockClear();
    const verifiedCookie = signToken(
      { userId: "u1", collection: "users", exp: Math.floor(Date.now() / 1000) + 300 },
      mockPayload.secret,
    );
    const verifiedAccess = await posts?.access?.read?.({
      req: {
        payload: mockPayload,
        headers: new Headers({ cookie: `${COOKIE_VERIFIED_MFA_NAME}=${verifiedCookie}` }),
        context: {},
        user: { id: "u1", collection: "users" },
      },
    } as never);
    expect(verifiedAccess).toBe(true);
    expect(mockPayload.findByID).not.toHaveBeenCalled();
  });

  it("avoids duplicate field injection and supports adminUi: false", () => {
    const collection: CollectionConfig = {
      slug: "users",
      auth: true,
      fields: [{ name: "email", type: "email" }],
    };

    const once = extendUserCollection(collection);
    const twice = extendUserCollection(once);
    expect(twice.fields).toHaveLength(once.fields.length);

    const headless = totpPlugin({ adminUi: false })(createBaseConfig([collection])) as Config;
    expect(headless.admin?.components?.views).toBeUndefined();
  });

  it("validates invalid options", () => {
    expect(() => resolveTotpPluginOptions({ backupCodeCount: -1 })).toThrow(/backupCodeCount/);
  });
});
