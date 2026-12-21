import type { Plugin } from "payload";
import { describe, expectTypeOf, it } from "vitest";

import {
  buildOtpauthUri,
  generateBackupCodes,
  generateTotpCode,
  generateTotpSecret,
  totpPlugin,
  verifyTotpCode,
} from "../src";
import type { TotpPluginOptions, TotpVerificationResult } from "../src";

describe("@payload-kit/totp types", () => {
  it("returns a Payload Plugin from totpPlugin", () => {
    const options: TotpPluginOptions = {
      issuer: "Acme",
      skipForOidc: true,
      adminUi: true,
      enforce: (user) => user.email.endsWith("@acme.com"),
    };
    const plugin = totpPlugin(options);
    expectTypeOf(plugin).toEqualTypeOf<Plugin>();
  });

  it("exposes typed TOTP helpers", () => {
    expectTypeOf(generateTotpSecret()).toEqualTypeOf<string>();
    expectTypeOf(generateTotpCode("JBSWY3DPEHPK3PXP")).toEqualTypeOf<string>();
    expectTypeOf(
      verifyTotpCode("JBSWY3DPEHPK3PXP", "123456"),
    ).toEqualTypeOf<TotpVerificationResult>();
    expectTypeOf(generateBackupCodes(8)).toEqualTypeOf<string[]>();
    expectTypeOf(
      buildOtpauthUri({ secret: "JBSWY3DPEHPK3PXP", accountName: "a@b.com", issuer: "Acme" }),
    ).toEqualTypeOf<string>();
  });
});
