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
  });

  describe("createRbac (Isolated instance)", () => {
    it("operates independently without relying on global registry", () => {
      const rbac = createRbac({
        roles: {
          admin: { capabilities: ["*"] },
          auditor: { capabilities: ["audit:read"] },
        },
        superAdminRole: "admin",
      });

      const auditorUser = { role: "auditor" };
      expect(rbac.hasRole(auditorUser, "auditor")).toBe(true);
      expect(rbac.hasRole(auditorUser, "admin")).toBe(false);

      expect(rbac.hasCapability(auditorUser, "audit:read")).toBe(true);
      expect(rbac.hasCapability(auditorUser, "audit:delete")).toBe(false);

      const adminUser = { role: "admin" };
      expect(rbac.hasCapability(adminUser, "audit:delete")).toBe(true);
    });
  });
});
