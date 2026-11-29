import type { Plugin } from "payload";
import { describe, expectTypeOf, it } from "vitest";

import { isSafeReturnToUrl, oidcPlugin, sanitizeReturnToUrl } from "../src";
import type { OidcPluginOptions } from "../src";

describe("@payload-kit/oidc types", () => {
  it("returns a Payload Plugin from oidcPlugin", () => {
    const plugin = oidcPlugin({
      issuer: "https://id.example.com",
      clientId: "client-id",
      clientSecret: "client-secret",
    });

    expectTypeOf(plugin).toEqualTypeOf<Plugin>();
  });

  it("preserves generic role types in OidcPluginOptions", () => {
    type AppRole = "admin" | "editor" | "viewer";

    const options: OidcPluginOptions<AppRole> = {
      issuer: "https://id.example.com",
      clientId: "client-id",
      clientSecret: "client-secret",
      roleMapping: {
        defaultRole: "viewer",
        map: {
          Admins: "admin",
          Editors: "editor",
        },
      },
      settingsAccess: {
        read: ({ req }) => Boolean(req.user),
        update: ({ req }) => Boolean(req.user),
      },
    };

    expectTypeOf(oidcPlugin(options)).toEqualTypeOf<Plugin>();
  });

  it("narrows unknown values with isSafeReturnToUrl", () => {
    const candidate: unknown = "/admin";
    if (isSafeReturnToUrl(candidate)) {
      expectTypeOf(candidate).toEqualTypeOf<string>();
    }
    expectTypeOf(sanitizeReturnToUrl(candidate)).toEqualTypeOf<string>();
  });
});
