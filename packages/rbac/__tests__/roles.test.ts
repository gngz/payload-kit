import { beforeEach, describe, expect, it } from "vitest";

import { registerRbacConfig, resetRbacConfig } from "../src/registry";
import { hasAllRoles, hasAnyRole, hasRole, resolveUserRoles } from "../src/roles/checker";

describe("RBAC: Role Checkers", () => {
  beforeEach(() => {
    resetRbacConfig();
  });

  describe("resolveUserRoles", () => {
    it("returns an empty array when user is null or undefined", () => {
      expect(resolveUserRoles(null)).toEqual([]);
      expect(resolveUserRoles()).toEqual([]);
    });

    it("extracts a single string role from user.role", () => {
      expect(resolveUserRoles({ role: "admin" })).toEqual(["admin"]);
    });

    it("trims whitespace from role values", () => {
      expect(resolveUserRoles({ role: "  operator  " })).toEqual(["operator"]);
    });

    it("ignores empty or whitespace-only role strings", () => {
      expect(resolveUserRoles({ role: " ".repeat(3) })).toEqual([]);
      expect(resolveUserRoles({ role: "" })).toEqual([]);
    });

    it("extracts roles from user.roles array", () => {
      expect(resolveUserRoles({ roles: ["admin", "editor", null, " ".repeat(3)] })).toEqual([
        "admin",
        "editor",
      ]);
    });

    it("supports a custom role field name", () => {
      expect(resolveUserRoles({ customRole: "manager" }, "customRole")).toEqual(["manager"]);
    });

    it("uses default rolesFieldName from global config if available", () => {
      registerRbacConfig({
        roles: {
          client: { capabilities: [] },
        },
        rolesFieldName: "userGroup",
      });

      expect(resolveUserRoles({ userGroup: "client" })).toEqual(["client"]);
    });
  });

  describe("hasRole", () => {
    it("returns true when user has the specific role", () => {
      expect(hasRole({ role: "admin" }, "admin")).toBe(true);
      expect(hasRole({ roles: ["manager", "editor"] }, "editor")).toBe(true);
    });

    it("returns false when user does not have the specified role", () => {
      expect(hasRole({ role: "customer" }, "admin")).toBe(false);
      expect(hasRole(null, "admin")).toBe(false);
    });
  });

  describe("hasAnyRole", () => {
    it("returns true if user has at least one of the target roles", () => {
      expect(hasAnyRole({ role: "editor" }, ["admin", "editor"])).toBe(true);
      expect(hasAnyRole({ roles: ["customer", "subscriber"] }, ["subscriber", "vip"])).toBe(true);
    });

    it("returns false if user has none of the target roles", () => {
      expect(hasAnyRole({ role: "customer" }, ["admin", "manager"])).toBe(false);
      expect(hasAnyRole({ role: "admin" }, [])).toBe(false);
      expect(hasAnyRole(null, ["admin"])).toBe(false);
    });
  });

  describe("hasAllRoles", () => {
    it("returns true if user has all required roles", () => {
      expect(hasAllRoles({ roles: ["admin", "verified"] }, ["admin", "verified"])).toBe(true);
      expect(hasAllRoles({ role: "admin" }, ["admin"])).toBe(true);
    });

    it("fails closed (returns false) when required roles list is empty or user is missing a role", () => {
      expect(hasAllRoles({ role: "admin" }, [])).toBe(false);
      expect(hasAllRoles(null, [])).toBe(false);
      expect(hasAllRoles({ roles: ["admin"] }, ["admin", "verified"])).toBe(false);
      expect(hasAllRoles(null, ["admin"])).toBe(false);
    });
  });

  describe("role field precedence and prototype safety", () => {
    it("prioritizes configured rolesFieldName over unrelated user.roles property", () => {
      const user = { appRole: "viewer", roles: ["admin"] };
      expect(resolveUserRoles(user, { rolesFieldName: "appRole" })).toEqual(["viewer"]);
      expect(hasRole(user, "admin", { rolesFieldName: "appRole" })).toBe(false);
      expect(hasRole(user, "viewer", { rolesFieldName: "appRole" })).toBe(true);
    });

    it("never falls back to user.role or user.roles when explicit rolesFieldName is empty or absent", () => {
      const revokedUser = { appRole: "", role: "admin", roles: ["admin"] };
      expect(resolveUserRoles(revokedUser, { rolesFieldName: "appRole" })).toEqual([]);
      expect(hasRole(revokedUser, "admin", { rolesFieldName: "appRole" })).toBe(false);
    });
  });
});
