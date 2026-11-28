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
      data: { password: "ThreeStudio#2026" },
      req: { locale: "pt" } as PayloadRequest,
    } as never);
    expect(validResult).toEqual({ password: "ThreeStudio#2026" });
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
});
