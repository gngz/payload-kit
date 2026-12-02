import { beforeEach, describe, expect, it } from "vitest";

import { hasAllCapabilities, hasAnyCapability, hasCapability } from "../src/capabilities/checker";
import { doesMatchCapability } from "../src/capabilities/matcher";
import { resolveRoleCapabilities, resolveUserCapabilities } from "../src/capabilities/resolver";
import { registerRbacConfig, resetRbacConfig } from "../src/registry";
import { hasRole } from "../src/roles/checker";
import type { RolesConfig } from "../src/types";

describe("RBAC: Capabilities", () => {
  beforeEach(() => {
    resetRbacConfig();
  });

  describe("doesMatchCapability", () => {
    it("matches exact capability string", () => {
      expect(doesMatchCapability("orders:create", "orders:create")).toBe(true);
      expect(doesMatchCapability("orders:read", "orders:create")).toBe(false);
    });

    it("matches wildcard * against any requested capability", () => {
      expect(doesMatchCapability("*", "orders:create")).toBe(true);
      expect(doesMatchCapability("*", "users:delete")).toBe(true);
    });

    it("matches domain wildcard against sub-actions", () => {
      expect(doesMatchCapability("orders:*", "orders:create")).toBe(true);
      expect(doesMatchCapability("orders:*", "orders:read")).toBe(true);
      expect(doesMatchCapability("orders:*", "orders:read:own")).toBe(true);
      expect(doesMatchCapability("orders:*", "stock:manage")).toBe(false);
    });

    it("trims whitespace before matching and rejects empty capability strings", () => {
      expect(doesMatchCapability("  orders:* ", " orders:create ")).toBe(true);
      expect(doesMatchCapability("", "")).toBe(false);
      expect(doesMatchCapability(" ".repeat(3), " ".repeat(3))).toBe(false);
      expect(doesMatchCapability("*", "")).toBe(false);
    });
  });

  describe("resolveRoleCapabilities and Inheritance", () => {
    const rolesConfig: RolesConfig = {
      guest: {
        capabilities: ["public:read"],
      },
      customer: {
        capabilities: ["orders:create", "orders:read-own"],
        inherits: ["guest"],
      },
      operator: {
        capabilities: ["orders:read", "orders:update", "stock:manage"],
        inherits: ["customer"],
      },
      manager: {
        capabilities: ["reports:view"],
        inherits: ["operator"],
      },
      cyclicA: {
        capabilities: ["a:read"],
        inherits: ["cyclicB"],
      },
      cyclicB: {
        capabilities: ["b:read"],
        inherits: ["cyclicA"],
      },
    };

    it("resolves direct capabilities of a role", () => {
      const guestCaps = resolveRoleCapabilities("guest", rolesConfig);
      expect([...guestCaps]).toEqual(["public:read"]);
    });

    it("recursively resolves inherited capabilities", () => {
      const operatorCaps = resolveRoleCapabilities("operator", rolesConfig);
      expect(operatorCaps.has("orders:read")).toBe(true);
      expect(operatorCaps.has("orders:update")).toBe(true);
      expect(operatorCaps.has("stock:manage")).toBe(true);
      expect(operatorCaps.has("orders:create")).toBe(true);
      expect(operatorCaps.has("orders:read-own")).toBe(true);
      expect(operatorCaps.has("public:read")).toBe(true);
      expect(operatorCaps.has("reports:view")).toBe(false);
    });

    it("safely handles circular role inheritance without stack overflow", () => {
      const capsA = resolveRoleCapabilities("cyclicA", rolesConfig);
      expect(capsA.has("a:read")).toBe(true);
      expect(capsA.has("b:read")).toBe(true);
    });

    it("returns empty set for non-existent role or Object.prototype keys", () => {
      expect(resolveRoleCapabilities("nonexistent", rolesConfig).size).toBe(0);
      expect(resolveRoleCapabilities("constructor", rolesConfig).size).toBe(0);
      expect(resolveRoleCapabilities("toString", rolesConfig).size).toBe(0);
    });
  });

  describe("hasCapability, hasAnyCapability, and hasAllCapabilities", () => {
    const rolesConfig: RolesConfig = {
      admin: {
        capabilities: ["*"],
      },
      operator: {
        capabilities: ["orders:*", "stock:manage"],
      },
      customer: {
        capabilities: ["orders:create", "orders:read-own"],
      },
    };

    beforeEach(() => {
      registerRbacConfig({
        roles: rolesConfig,
        superAdminRole: "admin",
      });
    });

    it("returns true for super-admin on any capability", () => {
      const adminUser = { role: "admin" };
      expect(hasCapability(adminUser, "users:delete")).toBe(true);
      expect(hasCapability(adminUser, "anything:goes")).toBe(true);
    });

    it("allows disabling super-admin bypass via options", () => {
      const adminUser = { role: "admin" };
      expect(
        hasCapability(adminUser, "nonexistent:cap", {
          superAdminRole: null,
          roles: {
            admin: { capabilities: ["some:cap"] },
          },
        }),
      ).toBe(false);
    });

    it("evaluates domain wildcard capabilities correctly", () => {
      const operatorUser = { role: "operator" };
      expect(hasCapability(operatorUser, "orders:read")).toBe(true);
      expect(hasCapability(operatorUser, "orders:update")).toBe(true);
      expect(hasCapability(operatorUser, "stock:manage")).toBe(true);
      expect(hasCapability(operatorUser, "users:manage")).toBe(false);
    });

    it("ignores direct user.capabilities by default and allows opt-in via allowDirectUserCapabilities", () => {
      const customUser = {
        role: "customer",
        capabilities: ["special:access", "*"],
      };
      expect(hasCapability(customUser, "orders:create")).toBe(true);
      expect(hasCapability(customUser, "special:access")).toBe(false);
      expect(hasCapability(customUser, "users:delete")).toBe(false);

      expect(
        hasCapability(customUser, "special:access", { allowDirectUserCapabilities: true }),
      ).toBe(true);
    });

    it("does not grant implicit super-admin bypass to 'admin' unless superAdminRole is explicitly configured", () => {
      resetRbacConfig();
      registerRbacConfig({
        roles: {
          admin: { capabilities: ["posts:read"] },
        },
      });

      const restrictedAdmin = { role: "admin" };
      expect(hasCapability(restrictedAdmin, "posts:read")).toBe(true);
      expect(hasCapability(restrictedAdmin, "users:delete")).toBe(false);
    });

    it("returns false for unauthenticated or null user", () => {
      expect(hasCapability(null, "orders:create")).toBe(false);
      expect(hasCapability(undefined, "orders:create")).toBe(false);
    });

    it("evaluates hasAnyCapability correctly", () => {
      const customer = { role: "customer" };
      expect(hasAnyCapability(customer, ["orders:create", "users:manage"])).toBe(true);
      expect(hasAnyCapability(customer, ["stock:manage", "users:manage"])).toBe(false);
      expect(hasAnyCapability(customer, [])).toBe(false);
      expect(hasAnyCapability(null, ["orders:create"])).toBe(false);
    });

    it("evaluates hasAllCapabilities correctly and fails closed on empty capability list", () => {
      const customer = { role: "customer" };
      expect(hasAllCapabilities(customer, ["orders:create", "orders:read-own"])).toBe(true);
      expect(hasAllCapabilities(customer, ["orders:create", "orders:read"])).toBe(false);
      expect(hasAllCapabilities(customer, [])).toBe(false);
      expect(hasAllCapabilities(null, [])).toBe(false);
      expect(hasAllCapabilities(null, ["orders:create"])).toBe(false);
    });

    it("resolves capabilities across multiple user roles", () => {
      const multiRoleUser = {
        roles: ["customer", "operator"],
      };
      const userCaps = resolveUserCapabilities(multiRoleUser);
      expect(userCaps.has("orders:create")).toBe(true);
      expect(userCaps.has("stock:manage")).toBe(true);
    });

    it("resolves capabilities for anonymous public role when user is unauthenticated", () => {
      registerRbacConfig<"public" | "admin", "site:read" | "models:read">({
        roles: {
          public: { capabilities: ["site:read", "models:read"] },
          admin: { capabilities: ["*"] },
        },
        anonymousRole: "public",
        superAdminRole: "admin",
      });

      expect(hasCapability(null, "site:read")).toBe(true);
      expect(hasCapability(null, "models:read")).toBe(true);
      expect(hasCapability(null, "users:delete")).toBe(false);
      expect(hasRole(null, "public")).toBe(true);
      expect(hasRole(null, "admin")).toBe(false);
    });
  });
});
