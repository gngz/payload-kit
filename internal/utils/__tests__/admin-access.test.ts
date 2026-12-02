import { describe, expect, it } from "vitest";

import { isDefaultAdminUser } from "../src/admin-access";

describe("isDefaultAdminUser", () => {
  it("returns false for nullish or non-object users", () => {
    expect(isDefaultAdminUser(null)).toBe(false);
    expect(isDefaultAdminUser(undefined)).toBe(false);
    expect(isDefaultAdminUser("admin")).toBe(false);
  });

  it("allows admin users with single role or roles array in the expected collection", () => {
    expect(isDefaultAdminUser({ role: "admin", collection: "users" })).toBe(true);
    expect(isDefaultAdminUser({ roles: ["editor", "admin"], collection: "users" })).toBe(true);
    expect(isDefaultAdminUser({ role: "admin" })).toBe(true);
  });

  it("rejects non-admin users", () => {
    expect(isDefaultAdminUser({ role: "editor", collection: "users" })).toBe(false);
    expect(isDefaultAdminUser({ roles: ["viewer"], collection: "users" })).toBe(false);
  });

  it("rejects admin users from a different auth collection", () => {
    expect(isDefaultAdminUser({ role: "admin", collection: "customers" })).toBe(false);
    expect(
      isDefaultAdminUser(
        { role: "admin", collection: "staff" },
        { expectedCollectionSlug: "staff" },
      ),
    ).toBe(true);
  });

  it("supports a custom rolesField", () => {
    expect(
      isDefaultAdminUser(
        { systemRoles: ["admin"], collection: "users" },
        { rolesField: "systemRoles" },
      ),
    ).toBe(true);
    expect(
      isDefaultAdminUser(
        { systemRoles: ["editor"], role: "admin", collection: "users" },
        { rolesField: "systemRoles" },
      ),
    ).toBe(false);
  });
});
