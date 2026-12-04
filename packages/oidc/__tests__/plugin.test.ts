import type { CollectionConfig, Config } from "payload";
import { describe, expect, it } from "vitest";

import {
  ENDPOINT_AUTHORIZE_PATH,
  ENDPOINT_CALLBACK_PATH,
  OIDC_LOGIN_BUTTON,
  SSO_SETTINGS_GLOBAL_SLUG,
} from "../src/constants";
import { OidcTokenError } from "../src/lib/token";
import { oidcPlugin } from "../src/plugin";

describe("OIDC Plugin Factory", () => {
  const baseCollection: CollectionConfig = {
    slug: "users",
    fields: [
      {
        name: "email",
        type: "email",
      },
      {
        name: "role",
        type: "select",
        options: ["admin", "editor"],
      },
    ],
  };

  const baseConfig: Config = {
    collections: [baseCollection],
    admin: {
      components: {
        beforeLogin: ["@/components/existing-banner"],
        afterLogin: ["@/components/existing-copyright"],
      },
    },
  } as unknown as Config;

  it("should return config unchanged when enabled: false", async () => {
    const plugin = oidcPlugin({
      enabled: false,
      issuer: "https://id.example.com",
      clientId: "test-client",
    });

    const result = (await plugin(baseConfig)) as Config;
    expect(result).toEqual(baseConfig);
  });

  it("should register authorize and callback endpoints", async () => {
    const plugin = oidcPlugin({
      enabled: true,
      issuer: "https://id.example.com",
      clientId: "test-client",
    });

    const result = (await plugin(baseConfig)) as Config;
    const endpointPaths = result.endpoints?.map((endpoint) => endpoint.path) || [];

    expect(endpointPaths).toContain(ENDPOINT_AUTHORIZE_PATH);
    expect(endpointPaths).toContain(ENDPOINT_CALLBACK_PATH);
  });

  it("should extend the user collection with oidc fields", async () => {
    const plugin = oidcPlugin({
      enabled: true,
      issuer: "https://id.example.com",
      clientId: "test-client",
    });

    const result = (await plugin(baseConfig)) as Config;
    const userCollection = result.collections?.find((c) => c.slug === "users");
    const fieldNames =
      userCollection?.fields.map((field) => ("name" in field ? field.name : undefined)) || [];

    expect(fieldNames).toContain("oidcSub");
    expect(fieldNames).toContain("authProvider");
    expect(fieldNames).toContain("lastOidcLogin");
  });

  it("should safely append button with clientProps without overwriting existing beforeLogin components", async () => {
    const plugin = oidcPlugin({
      enabled: true,
      issuer: "https://id.example.com",
      clientId: "test-client",
      ui: {
        injection: "beforeLogin",
        providerIcon: "shield",
        buttonLabel: { pt: "Entrar", en: "Sign in" },
      },
    });

    const result = (await plugin(baseConfig)) as Config;
    const beforeLogin = result.admin?.components?.beforeLogin || [];

    expect(beforeLogin).toHaveLength(2);
    expect(beforeLogin[0]).toBe("@/components/existing-banner");
    expect(beforeLogin[1]).toEqual({
      path: OIDC_LOGIN_BUTTON,
      clientProps: {
        providerIcon: "shield",
        buttonLabel: { pt: "Entrar", en: "Sign in" },
      },
    });
  });

  it("should not duplicate login button if already registered in beforeLogin", async () => {
    const configWithButton: Config = {
      ...baseConfig,
      admin: {
        components: {
          beforeLogin: [{ path: OIDC_LOGIN_BUTTON }],
        },
      },
    } as unknown as Config;

    const plugin = oidcPlugin({
      enabled: true,
      issuer: "https://id.example.com",
      clientId: "test-client",
      ui: {
        injection: "beforeLogin",
      },
    });

    const result = (await plugin(configWithButton)) as Config;
    expect(result.admin?.components?.beforeLogin).toHaveLength(1);
  });

  it("should register sso-settings global with custom adminGroup when enableAdminSettingsGlobal is true", async () => {
    const plugin = oidcPlugin({
      enabled: true,
      issuer: "https://id.example.com",
      clientId: "test-client",
      enableAdminSettingsGlobal: true,
      autoCreateUser: true,
      adminGroup: "Administração",
    });

    const result = (await plugin(baseConfig)) as Config;
    const ssoGlobal = result.globals?.find((g) => g.slug === SSO_SETTINGS_GLOBAL_SLUG);

    expect(ssoGlobal).toBeDefined();
    expect(ssoGlobal?.admin?.group).toBe("Administração");

    const readAccess = ssoGlobal?.access?.read;
    expect(typeof readAccess).toBe("function");
    expect(readAccess?.({ req: { user: { role: "admin", collection: "users" } } } as never)).toBe(
      true,
    );
    expect(readAccess?.({ req: { user: { role: "admin" } } } as never)).toBe(true);
    expect(
      readAccess?.({ req: { user: { role: "admin", collection: "customers" } } } as never),
    ).toBe(false);
    expect(readAccess?.({ req: { user: { role: "operator" } } } as never)).toBe(false);
    expect(readAccess?.({ req: { user: undefined } } as never)).toBe(false);

    const autoCreateField = ssoGlobal?.fields.find(
      (field) => "name" in field && field.name === "autoCreateUser",
    );
    expect((autoCreateField as { defaultValue?: unknown })?.defaultValue).toBe(true);
  });

  it("should honor custom settingsAccess overrides on sso-settings global", async () => {
    const plugin = oidcPlugin({
      enabled: true,
      issuer: "https://id.example.com",
      clientId: "test-client",
      enableAdminSettingsGlobal: true,
      settingsAccess: {
        read: ({ req: { user } }) => (user as { role?: string } | undefined)?.role === "superadmin",
        update: () => false,
      },
    });

    const result = (await plugin(baseConfig)) as Config;
    const ssoGlobal = result.globals?.find((g) => g.slug === SSO_SETTINGS_GLOBAL_SLUG);

    expect(ssoGlobal?.access?.read?.({ req: { user: { role: "superadmin" } } } as never)).toBe(
      true,
    );
    expect(ssoGlobal?.access?.read?.({ req: { user: { role: "admin" } } } as never)).toBe(false);
    expect(ssoGlobal?.access?.update?.({ req: { user: { role: "superadmin" } } } as never)).toBe(
      false,
    );
  });

  it("should reject unsafe allowedAlgorithms when plugin is enabled", () => {
    const plugin = oidcPlugin({
      enabled: true,
      issuer: "https://id.example.com",
      clientId: "test-client",
      allowedAlgorithms: ["HS256"],
    });

    expect(() => plugin(baseConfig)).toThrow(OidcTokenError);
  });

  it("should reject blank stateSigningSecret when plugin is enabled", () => {
    const plugin = oidcPlugin({
      enabled: true,
      issuer: "https://id.example.com",
      clientId: "test-client",
      stateSigningSecret: " ".repeat(3),
    });

    expect(() => plugin(baseConfig)).toThrow();
  });

  it("should accept valid PQC allowedAlgorithms configuration", async () => {
    const plugin = oidcPlugin({
      enabled: true,
      issuer: "https://id.example.com",
      clientId: "test-client",
      allowedAlgorithms: ["ML-DSA-65", "ML-DSA-87", "ES256"],
    });

    const result = (await plugin(baseConfig)) as Config;
    expect(result.endpoints?.length).toBeGreaterThan(0);
  });
});
