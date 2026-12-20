import type { CollectionConfig, Config, Field } from "payload";
import { describe, expect, it } from "vitest";

import { extendUserCollection, resolveTotpPluginOptions, TOTP_FIELDS, totpPlugin } from "../src";

function createBaseConfig(collections: CollectionConfig[] = []): Config {
  return {
    collections,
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

  it("extends target auth collection and registers all 7 endpoints", () => {
    const baseConfig = createBaseConfig([
      { slug: "users", auth: true, fields: [{ name: "email", type: "email" }] },
      { slug: "posts", fields: [{ name: "title", type: "text" }] },
    ]);

    const result = totpPlugin({ issuer: "Acme" })(baseConfig) as Config;

    const users = result.collections?.find((collection) => collection.slug === "users");
    const posts = result.collections?.find((collection) => collection.slug === "posts");
    expect(users).toBeDefined();
    expect(posts?.fields).toHaveLength(1);

    const fieldNames = (users?.fields ?? [])
      .filter((field): field is Field & { name: string } => "name" in field)
      .map((field) => field.name);

    expect(fieldNames).toContain(TOTP_FIELDS.enabled);
    expect(fieldNames).toContain(TOTP_FIELDS.verifiedAt);
    expect(fieldNames).toContain(TOTP_FIELDS.secret);
    expect(fieldNames).toContain(TOTP_FIELDS.backupCodes);
    expect(fieldNames).toContain(TOTP_FIELDS.lastUsedCounter);

    // Private fields deny read/create/update via API
    const secretField = users?.fields.find(
      (field) => "name" in field && field.name === TOTP_FIELDS.secret,
    );
    expect(secretField && "access" in secretField).toBe(true);
    if (secretField && "access" in secretField && secretField.access) {
      expect(secretField.access.read?.({} as never)).toBe(false);
      expect(secretField.access.create?.({} as never)).toBe(false);
      expect(secretField.access.update?.({} as never)).toBe(false);
    }

    const endpointPaths = (result.endpoints ?? []).map((endpoint) => ({
      method: endpoint.method,
      path: endpoint.path,
    }));

    expect(endpointPaths).toEqual([
      { method: "get", path: "/totp/status" },
      { method: "post", path: "/totp/setup" },
      { method: "post", path: "/totp/verify-setup" },
      { method: "post", path: "/totp/login" },
      { method: "post", path: "/totp/verify" },
      { method: "post", path: "/totp/disable" },
      { method: "post", path: "/totp/backup-codes" },
    ]);
  });

  it("avoids duplicate field injection when extendUserCollection runs twice", () => {
    const collection: CollectionConfig = {
      slug: "users",
      auth: true,
      fields: [{ name: "email", type: "email" }],
    };

    const once = extendUserCollection(collection);
    const twice = extendUserCollection(once);

    expect(twice.fields).toHaveLength(once.fields.length);
  });

  it("normalizes endpointPrefix and validates invalid options", () => {
    expect(resolveTotpPluginOptions({ endpointPrefix: "mfa/" }).endpointPrefix).toBe("/mfa");
    expect(resolveTotpPluginOptions({ endpointPrefix: "/" }).endpointPrefix).toBe("/totp");

    expect(() => resolveTotpPluginOptions({ encryptionSecret: " ".repeat(3) })).toThrow(
      /encryptionSecret/,
    );
    expect(() => resolveTotpPluginOptions({ tokenSigningSecret: "" })).toThrow(
      /tokenSigningSecret/,
    );
    expect(() => resolveTotpPluginOptions({ period: 0 })).toThrow(/period/);
    expect(() => resolveTotpPluginOptions({ window: -1 })).toThrow(/window/);
    expect(() => resolveTotpPluginOptions({ backupCodeCount: -1 })).toThrow(/backupCodeCount/);
    expect(() => resolveTotpPluginOptions({ pendingTokenTtlSeconds: 0 })).toThrow(
      /pendingTokenTtlSeconds/,
    );
    expect(() => resolveTotpPluginOptions({ setupTokenTtlSeconds: 0 })).toThrow(
      /setupTokenTtlSeconds/,
    );
    expect(() => resolveTotpPluginOptions({ maxPendingAttempts: 0 })).toThrow(/maxPendingAttempts/);
  });
});
