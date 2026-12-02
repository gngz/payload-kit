import type { Payload } from "payload";
import { describe, expect, it, vi } from "vitest";

import { readSsoSettingsGlobal, resolveSsoRuntimeSettings } from "../src/lib/settings";
import type { SanitizedOidcPluginOptions } from "../src/types";

describe("OIDC Runtime Settings & Global Integration", () => {
  const baseOptions: SanitizedOidcPluginOptions = {
    enabled: true,
    issuer: "https://auth.example.com",
    clientId: "test-client",
    autoCreateUser: false,
    enableAdminSettingsGlobal: true,
    roleMapping: {
      claim: "groups",
      userField: "role",
      map: {
        admins: "admin",
      },
    },
  };

  it("should skip reading global when enableAdminSettingsGlobal is false", async () => {
    const findGlobal = vi.fn();
    const payload = { findGlobal } as unknown as Payload;

    const document_ = await readSsoSettingsGlobal(payload, false);
    expect(document_).toBeUndefined();
    expect(findGlobal).not.toHaveBeenCalled();
  });

  it("should merge global overrides including disabled state, autoCreateUser, labels, and groupMappings", async () => {
    const payload = {
      findGlobal: vi.fn().mockResolvedValue({
        enabled: false,
        autoCreateUser: true,
        buttonLabelPt: "Entrar com Empresa",
        buttonLabelEn: "Sign in with Company",
        groupMappings: [
          { oidcGroup: "ops-team", mappedRole: "operator" },
          { oidcGroup: "", mappedRole: "ignored" },
        ],
      }),
    } as unknown as Payload;

    const resolved = await resolveSsoRuntimeSettings(payload, baseOptions);

    expect(resolved.ssoEnabled).toBe(false);
    expect(resolved.autoCreateUser).toBe(true);
    expect(resolved.buttonLabel).toEqual({
      pt: "Entrar com Empresa",
      en: "Sign in with Company",
    });
    expect(resolved.roleMapping?.map).toEqual({
      admins: "admin",
      "ops-team": "operator",
    });
  });

  it("should fail closed (ssoEnabled: false) if findGlobal fails when enableAdminSettingsGlobal is true", async () => {
    const warn = vi.fn();
    const payload = {
      findGlobal: vi.fn().mockRejectedValue(new Error("DB offline")),
      logger: { warn },
    } as unknown as Payload;

    const resolved = await resolveSsoRuntimeSettings(payload, baseOptions);

    expect(resolved.ssoEnabled).toBe(false);
    expect(resolved.autoCreateUser).toBe(false);
    expect(resolved.roleMapping?.map).toEqual({ admins: "admin" });
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
