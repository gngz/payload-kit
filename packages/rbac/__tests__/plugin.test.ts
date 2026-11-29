import type { CollectionConfig, Config, SelectField } from "payload";
import { beforeEach, describe, expect, it } from "vitest";

import { createRbac, rbacPlugin } from "../src/plugin";
import { getRbacConfig, resetRbacConfig } from "../src/registry";

describe("RBAC: Plugin & Factory", () => {
  beforeEach(() => {
    resetRbacConfig();
  });

  describe("rbacPlugin", () => {
    it("registers configuration into the global registry", () => {
      rbacPlugin({
        roles: {
          admin: { capabilities: ["*"] },
        },
        defaultRole: "admin",
      });

      const config = getRbacConfig();
      expect(config).not.toBeNull();
      expect(config?.defaultRole).toBe("admin");
    });

    it("leaves collection fields untouched when syncUserRolesField is false", async () => {
      const plugin = rbacPlugin({
        roles: {
          admin: { capabilities: ["*"], label: "Administrador" },
          customer: { capabilities: [], label: "Cliente" },
        },
        syncUserRolesField: false,
      });

      const dummyCollection: CollectionConfig = {
        slug: "users",
        fields: [
          {
            name: "role",
            type: "select",
            options: ["old_role"],
          },
        ],
      };

      const result = await plugin({
        collections: [dummyCollection],
      } as Config);

      const roleField = result.collections?.[0]?.fields[0] as SelectField;
      expect(roleField.options).toEqual(["old_role"]);
    });

    it("synchronizes user role select field options when syncUserRolesField is true", async () => {
      const plugin = rbacPlugin({
        roles: {
          admin: { capabilities: ["*"], label: "Administrador" },
          operator: { capabilities: [], label: "Operador" },
        },
        defaultRole: "operator",
        syncUserRolesField: true,
      });

      const dummyCollection: CollectionConfig = {
        slug: "users",
        fields: [
          {
            name: "role",
            type: "select",
            options: [{ label: "Old", value: "old" }],
          },
        ],
      };

      const result = await plugin({
        collections: [dummyCollection],
      } as Config);

      const roleField = result.collections?.[0]?.fields[0] as SelectField;
      expect(roleField.options).toEqual([
        { label: "Administrador", value: "admin" },
        { label: "Operador", value: "operator" },
      ]);
      expect(roleField.defaultValue).toBe("operator");
    });

    it("handles custom userCollectionSlug, rolesFieldName, fallback labels, and non-matching collections/fields", async () => {
      const plugin = rbacPlugin({
        roles: {
          superadmin: { capabilities: ["*"] },
          reviewer: { capabilities: ["posts:read"], label: { en: "Reviewer", pt: "Revisor" } },
        },
        userCollectionSlug: "staff",
        rolesFieldName: "staffRole",
        syncUserRolesField: true,
      });

      const postsCollection: CollectionConfig = {
        slug: "posts",
        fields: [{ name: "title", type: "text" }],
      };
      const staffCollection: CollectionConfig = {
        slug: "staff",
        fields: [
          { name: "email", type: "email" },
          {
            name: "staffRole",
            type: "select",
            defaultValue: "reviewer",
            options: [],
          },
        ],
      };

      const result = await plugin({
        collections: [postsCollection, staffCollection],
      } as Config);

      expect(result.collections?.[0]).toEqual(postsCollection);
      const emailField = result.collections?.[1]?.fields[0];
      expect(emailField).toEqual({ name: "email", type: "email" });

      const roleField = result.collections?.[1]?.fields[1] as SelectField;
      expect(roleField.options).toEqual([
        { label: "superadmin", value: "superadmin" },
        { label: { en: "Reviewer", pt: "Revisor" }, value: "reviewer" },
      ]);
      expect(roleField.defaultValue).toBe("reviewer");
    });
  });

  describe("createRbac (Isolated instance)", () => {
    it("operates independently without relying on global registry", () => {
      const rbac = createRbac({
        roles: {
          admin: { capabilities: ["*"] },
          auditor: { capabilities: ["audit:read", "reports:export"] },
          editor: { capabilities: ["posts:read", "posts:write"] },
        },
        superAdminRole: "admin",
        rolesFieldName: "roles",
      });

      const auditorUser = { roles: ["auditor"] };
      const multiRoleUser = { roles: ["auditor", "editor"] };
      const adminUser = { roles: ["admin"] };

      expect(rbac.resolveRoles(auditorUser)).toEqual(["auditor"]);
      expect(rbac.hasRole(auditorUser, "auditor")).toBe(true);
      expect(rbac.hasRole(auditorUser, "admin")).toBe(false);
      expect(rbac.hasAnyRole(auditorUser, ["editor", "auditor"])).toBe(true);
      expect(rbac.hasAllRoles(multiRoleUser, ["auditor", "editor"])).toBe(true);
      expect(rbac.hasAllRoles(auditorUser, ["auditor", "editor"])).toBe(false);

      expect(rbac.hasCapability(auditorUser, "audit:read")).toBe(true);
      expect(rbac.hasCapability(auditorUser, "audit:delete")).toBe(false);
      expect(rbac.hasAnyCapability(auditorUser, ["posts:write", "audit:read"])).toBe(true);
      expect(rbac.hasAllCapabilities(auditorUser, ["audit:read", "reports:export"])).toBe(true);
      expect(rbac.hasCapability(adminUser, "audit:delete")).toBe(true);

      expect(rbac.resolveRoleCapabilities("editor")).toEqual(
        new Set(["posts:read", "posts:write"]),
      );
      expect(rbac.resolveUserCapabilities(auditorUser)).toContain("audit:read");
      expect(rbac.doesMatchCapability("posts:*", "posts:write")).toBe(true);

      const roleGuard = rbac.requireRole("auditor");
      const capGuard = rbac.requireCapability("audit:read");
      const fieldRoleGuard = rbac.requireFieldRole("auditor");
      const fieldCapGuard = rbac.requireFieldCapability("audit:read");

      expect(roleGuard({ req: { user: auditorUser } } as never)).toBe(true);
      expect(capGuard({ req: { user: auditorUser } } as never)).toBe(true);
      expect(fieldRoleGuard({ req: { user: auditorUser } } as never)).toBe(true);
      expect(fieldCapGuard({ req: { user: auditorUser } } as never)).toBe(true);

      expect(typeof rbac.plugin()).toBe("function");
    });

    it("propagates anonymousRole to checkers and access guards in createRbac", () => {
      const rbac = createRbac({
        roles: {
          public: { capabilities: ["catalog:read"] },
          editor: { capabilities: ["orders:delete"] },
          admin: { capabilities: ["*"] },
        },
        anonymousRole: "public",
      });

      expect(rbac.resolveRoles(null)).toEqual(["public"]);
      expect(rbac.hasRole(null, "public")).toBe(true);
      expect(rbac.hasCapability(null, "catalog:read")).toBe(true);
      expect(rbac.hasCapability(null, "orders:delete")).toBe(false);
      expect(rbac.resolveUserCapabilities(null)).toEqual(new Set(["catalog:read"]));

      expect(rbac.requireRole("public")({ req: { user: null } } as never)).toBe(true);
      expect(rbac.requireRole("admin")({ req: { user: null } } as never)).toBe(false);
      expect(rbac.requireCapability("catalog:read")({ req: { user: null } } as never)).toBe(true);
      expect(rbac.requireCapability("orders:delete")({ req: { user: null } } as never)).toBe(false);
      expect(rbac.requireFieldRole("public")({ req: { user: null } } as never)).toBe(true);
      expect(rbac.requireFieldCapability("catalog:read")({ req: { user: null } } as never)).toBe(
        true,
      );
    });
  });
});
