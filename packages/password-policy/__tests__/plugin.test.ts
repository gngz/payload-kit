import { type CollectionConfig, type Config, type PayloadRequest, ValidationError } from "payload";
import { describe, expect, it } from "vitest";

import { passwordPolicyPlugin } from "../src";

function makeConfig(collections: CollectionConfig[]): Config {
  return { collections } as Config;
}

describe("passwordPolicyPlugin", () => {
  it("applies password validation hook only to auth collections", async () => {
    const plugin = passwordPolicyPlugin();
    const config = await plugin(
      makeConfig([
        { slug: "users", auth: true, fields: [] },
        { slug: "posts", fields: [] },
      ]),
    );

    const users = config.collections?.find((c) => c.slug === "users");
    const posts = config.collections?.find((c) => c.slug === "posts");

    expect(users?.hooks?.beforeValidate).toHaveLength(1);
    expect(posts?.hooks?.beforeValidate).toBeUndefined();
  });

  it("validates passwords in pt and en via the beforeValidate hook", async () => {
    const plugin = passwordPolicyPlugin();
    const config = await plugin(makeConfig([{ slug: "users", auth: true, fields: [] }]));
    const hook = config.collections?.[0]?.hooks?.beforeValidate?.[0];

    expect(hook).toBeDefined();

    expect(() =>
      hook!({
        data: { password: "weak" },
        req: { locale: "en" } as PayloadRequest,
      } as never),
    ).toThrow(ValidationError);

    const validResult = await hook!({
      data: { password: "PayloadKit#2026" },
      req: { locale: "pt" } as PayloadRequest,
    } as never);
    expect(validResult).toEqual({ password: "PayloadKit#2026" });
  });

  it("rejects common and personal-info based passwords through the hook", async () => {
    const plugin = passwordPolicyPlugin();
    const config = await plugin(makeConfig([{ slug: "users", auth: true, fields: [] }]));
    const hook = config.collections?.[0]?.hooks?.beforeValidate?.[0];

    expect(hook).toBeDefined();

    expect(() =>
      hook!({
        data: { password: "P@ssw0rd#2026" },
        req: { locale: "en" } as PayloadRequest,
      } as never),
    ).toThrow(ValidationError);

    expect(() =>
      hook!({
        data: {
          email: "diogo.silva@example.com",
          name: "Diogo Silva",
          password: "DiogoSilva#2026",
        },
        req: { locale: "en" } as PayloadRequest,
      } as never),
    ).toThrow(ValidationError);
  });

  it("does nothing when disabled", async () => {
    const plugin = passwordPolicyPlugin({ enabled: false });
    const input = makeConfig([{ slug: "users", auth: true, fields: [] }]);
    expect(await plugin(input)).toBe(input);
  });

  it("targets only specified collections when collections option is provided", async () => {
    const plugin = passwordPolicyPlugin({ collections: ["users"] });
    const config = await plugin(
      makeConfig([
        { slug: "users", auth: true, fields: [] },
        { slug: "customers", auth: true, fields: [] },
      ]),
    );

    const users = config.collections?.find((c) => c.slug === "users");
    const customers = config.collections?.find((c) => c.slug === "customers");

    expect(users?.hooks?.beforeValidate).toHaveLength(1);
    expect(customers?.hooks?.beforeValidate).toBeUndefined();
  });

  it("attaches a virtual hidden password field validator for resetPassword flows", async () => {
    const plugin = passwordPolicyPlugin({ defaultLocale: "en" });
    const config = await plugin(makeConfig([{ slug: "users", auth: true, fields: [] }]));
    const passwordField = config.collections?.[0]?.fields.find(
      (field) => "name" in field && field.name === "password",
    );

    expect(passwordField).toBeDefined();
    expect(passwordField?.type).toBe("text");
    if (!passwordField || passwordField.type !== "text" || passwordField.hasMany) return;

    expect(passwordField.hidden).toBe(true);
    expect(passwordField.virtual).toBe(true);
    expect(typeof passwordField.validate).toBe("function");

    const weakResult = await passwordField.validate?.("123", {
      data: { email: "alice@example.com", password: "123" },
      req: { i18n: { language: "en" } } as unknown as PayloadRequest,
    } as never);
    expect(typeof weakResult).toBe("string");

    const personalInfoResult = await passwordField.validate?.("AliceReset#2026", {
      data: { email: "alice@example.com", name: "Alice", password: "AliceReset#2026" },
      req: { i18n: { language: "en" } } as unknown as PayloadRequest,
    } as never);
    expect(typeof personalInfoResult).toBe("string");

    const strongResult = await passwordField.validate?.("PayloadKit#2026", {
      data: { email: "alice@example.com", password: "PayloadKit#2026" },
      req: { i18n: { language: "en" } } as unknown as PayloadRequest,
    } as never);
    expect(strongResult).toBe(true);
  });

  it("merges originalDoc on update so rejectPersonalInfo still applies", async () => {
    const plugin = passwordPolicyPlugin({ defaultLocale: "en" });
    const config = await plugin(makeConfig([{ slug: "users", auth: true, fields: [] }]));
    const hook = config.collections?.[0]?.hooks?.beforeValidate?.[0];

    expect(() =>
      hook!({
        data: { password: "DiogoSilva#2026" },
        originalDoc: { email: "diogo.silva@example.com", name: "Diogo Silva" },
        req: { i18n: { language: "en" } } as unknown as PayloadRequest,
      } as never),
    ).toThrow(ValidationError);
  });

  it("resolves req.i18n.language and supports custom locales", async () => {
    const plugin = passwordPolicyPlugin({
      defaultLocale: "pt",
      extraRules: [
        {
          check: (password) => !password.toLowerCase().includes("acme"),
          messages: {
            en: "No company name.",
            es: "Sin nombre de empresa.",
            pt: "Sem nome da empresa.",
          },
        },
      ],
    });
    const config = await plugin(makeConfig([{ slug: "users", auth: true, fields: [] }]));
    const hook = config.collections?.[0]?.hooks?.beforeValidate?.[0];

    try {
      await hook!({
        data: { password: "AcmeValid#2026" },
        req: { i18n: { language: "es-ES" } } as unknown as PayloadRequest,
      } as never);
      expect.unreachable("Should have thrown ValidationError");
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationError);
      expect((error as ValidationError).data.errors[0]?.message).toBe("Sin nombre de empresa.");
    }
  });

  it("skips validation when context.skipPasswordPolicy is true", async () => {
    const plugin = passwordPolicyPlugin({ defaultLocale: "en" });
    const config = await plugin(makeConfig([{ slug: "users", auth: true, fields: [] }]));
    const hook = config.collections?.[0]?.hooks?.beforeValidate?.[0];
    const passwordField = config.collections?.[0]?.fields.find(
      (field) => "name" in field && field.name === "password",
    );

    const hookResult = await hook!({
      data: { password: "123" },
      context: { skipPasswordPolicy: true },
      req: { i18n: { language: "en" } } as unknown as PayloadRequest,
    } as never);
    expect(hookResult).toEqual({ password: "123" });

    if (!passwordField || passwordField.type !== "text" || passwordField.hasMany) return;

    const fieldResult = await passwordField.validate?.("123", {
      data: { password: "123" },
      req: { context: { skipPasswordPolicy: true } } as unknown as PayloadRequest,
    } as never);
    expect(fieldResult).toBe(true);
  });
});
