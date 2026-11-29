import type { Plugin } from "payload";
import { describe, expectTypeOf, it } from "vitest";

import {
  buildPasswordRules,
  createPasswordValidator,
  passwordPolicyPlugin,
  validatePassword,
} from "../src";
import type { PasswordRule } from "../src";

describe("@payload-kit/password-policy types", () => {
  it("returns a Payload Plugin from passwordPolicyPlugin", () => {
    const plugin = passwordPolicyPlugin({
      minLength: 12,
      requireUppercase: true,
      requireNumber: true,
    });

    expectTypeOf(plugin).toEqualTypeOf<Plugin>();
  });

  it("exposes typed rule builder and validators", () => {
    const rules = buildPasswordRules({ minLength: 10 });
    expectTypeOf(rules).toEqualTypeOf<PasswordRule[]>();
    expectTypeOf(validatePassword("Password123!")).toEqualTypeOf<true | string>();

    const validator = createPasswordValidator(rules, "en");
    expectTypeOf(validator("Password123!")).toEqualTypeOf<true | string>();
  });
});
