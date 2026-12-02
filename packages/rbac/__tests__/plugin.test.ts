import type { CollectionConfig, Config, SelectField } from "payload";
import { beforeEach, describe, expect, it } from "vitest";

import { requireFieldAuth } from "../src/access/field-guards";
import { requireAuth } from "../src/access/guards";
import { hasCapability } from "../src/capabilities/checker";
import { createRbac, createRoleField, rbacPlugin } from "../src/plugin";
import { getRbacConfig, resetRbacConfig } from "../src/registry";
import { hasRole, resolveUserRoles } from "../src/roles/checker";

const canCustomUpdate = () => true;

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

    it("creates the root role field with default write protection and applies roleFieldOverrides (SEC-09)", async () => {
      const plugin = rbacPlugin({
        roles: {
          admin: { capabilities: ["*"] },
          member: { capabilities: ["posts:read"] },
        },
        superAdminRole: "admin",
        defaultRole: "member",
        userCollectionSlug: "users",
        syncUserRolesField: true,
        roleFieldOverrides: {
          admin: { position: "sidebar" },
          access: { update: canCustomUpdate },
        },
      });

      const usersCollection: CollectionConfig = {
        slug: "users",
        fields: [{ name: "email", type: "email" }],
      };

      const result = await plugin({ collections: [usersCollection] } as Config);
      const roleField = result.collections?.[0]?.fields.find(
        (field) => "name" in field && field.name === "role",
      ) as SelectField | undefined;

      expect(roleField?.type).toBe("select");
      expect(roleField?.options).toEqual([
        { label: "admin", value: "admin" },
        { label: "member", value: "member" },
      ]);
      expect(roleField?.defaultValue).toBe("member");
      expect(roleField?.admin?.position).toBe("sidebar");

      // Custom update override is preserved, while missing create guard defaults to superAdminRole
      expect(roleField?.access?.update).toBe(canCustomUpdate);
      expect(
        roleField?.access?.create?.({
          req: { user: { role: "member", collection: "users" } },
        } as never),
      ).toBe(false);
      expect(
        roleField?.access?.create?.({
          req: { user: { role: "admin", collection: "users" } },
        } as never),
      ).toBe(true);
    });

    it("builds a write-protected role field via createRoleField and rbac.roleField()", () => {
      const rbac = createRbac({
        roles: {
          admin: { capabilities: ["*"], label: "Admin" },
          editor: { capabilities: ["posts:write"], label: "Editor" },
        },
        superAdminRole: "admin",
        defaultRole: "editor",
        userCollectionSlug: "users",
      });

      const field = rbac.roleField({ admin: { position: "sidebar" } });
      expect(field.name).toBe("role");
      expect(field.type).toBe("select");
      expect(field.defaultValue).toBe("editor");
      expect(field.admin?.position).toBe("sidebar");
      expect(field.options).toEqual([
        { label: "Admin", value: "admin" },
        { label: "Editor", value: "editor" },
      ]);
      expect(
        field.access?.update?.({
          req: { user: { role: "editor", collection: "users" } },
        } as never),
      ).toBe(false);
      expect(
        field.access?.update?.({
          req: { user: { role: "admin", collection: "users" } },
        } as never),
      ).toBe(true);

      // Standalone createRoleField without superAdminRole defaults write access to nobodyField
      const lockedField = createRoleField({
        roles: { member: { capabilities: [] } },
      });
      expect(
        lockedField.access?.create?.({
          req: { user: { role: "admin", collection: "users" } },
        } as never),
      ).toBe(false);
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

    it("does not inherit global rbacPlugin options when omitted in createRbac (SEC-02)", () => {
      rbacPlugin({
        roles: {
          admin: { capabilities: ["*"] },
          public: { capabilities: ["billing:read"] },
        },
        superAdminRole: "admin",
        anonymousRole: "public",
        rolesFieldName: "globalRole",
        allowDirectUserCapabilities: true,
        userCollectionSlug: "users",
      });

      const billingRbac = createRbac({
        roles: {
          billing: { capabilities: ["billing:read"] },
          admin: { capabilities: [] },
        },
      });

      const globalAdmin = {
        collection: "users",
        role: "admin",
        globalRole: "admin",
        capabilities: ["*"],
      };
      const billingUser = {
        collection: "customers",
        role: "billing",
      };

      // Omitted superAdminRole must NOT inherit global "admin"
      expect(billingRbac.hasCapability(globalAdmin, "billing:delete")).toBe(false);
      // Omitted allowDirectUserCapabilities must NOT inherit global true
      expect(billingRbac.hasCapability(globalAdmin, "billing:read")).toBe(false);
      expect(billingRbac.resolveUserCapabilities(globalAdmin)).toEqual(new Set());
      // Omitted anonymousRole must NOT inherit global "public"
      expect(billingRbac.resolveRoles(null)).toEqual([]);
      expect(billingRbac.hasRole(null, "public")).toBe(false);
      // Omitted rolesFieldName must NOT inherit global "globalRole"
      expect(billingRbac.resolveRoles({ globalRole: "billing" })).toEqual([]);
      expect(billingRbac.resolveRoles(billingUser)).toEqual(["billing"]);
      // Omitted userCollectionSlug must NOT inherit global "users"
      expect(billingRbac.requireAuth()({ req: { user: billingUser } } as never)).toBe(true);
      expect(billingRbac.requireFieldAuth()({ req: { user: billingUser } } as never)).toBe(true);
    });

    it("enforces userCollectionSlug at runtime to prevent auth collection confusion (SEC-01)", () => {
      rbacPlugin({
        roles: {
          admin: { capabilities: ["*"] },
          editor: { capabilities: ["posts:write"] },
        },
        superAdminRole: "admin",
        allowDirectUserCapabilities: true,
        userCollectionSlug: "users",
      });

      const internalAdmin = {
        id: "1",
        collection: "users",
        role: "admin",
        capabilities: ["posts:write"],
      };
      const externalCustomerSpoofingAdmin = {
        id: "2",
        collection: "customers",
        role: "admin",
        capabilities: ["*"],
      };
      const missingCollectionUser = {
        id: "3",
        role: "admin",
        capabilities: ["*"],
      };

      expect(resolveUserRoles(internalAdmin)).toEqual(["admin"]);
      expect(hasRole(internalAdmin, "admin")).toBe(true);
      expect(hasCapability(internalAdmin, "posts:write")).toBe(true);
      expect(requireAuth()({ req: { user: internalAdmin } } as never)).toBe(true);
      expect(requireFieldAuth()({ req: { user: internalAdmin } } as never)).toBe(true);

      // Foreign auth collection is rejected everywhere (including superAdminRole and direct capabilities)
      expect(resolveUserRoles(externalCustomerSpoofingAdmin)).toEqual([]);
      expect(hasRole(externalCustomerSpoofingAdmin, "admin")).toBe(false);
      expect(hasCapability(externalCustomerSpoofingAdmin, "posts:write")).toBe(false);
      expect(requireAuth()({ req: { user: externalCustomerSpoofingAdmin } } as never)).toBe(false);
      expect(requireFieldAuth()({ req: { user: externalCustomerSpoofingAdmin } } as never)).toBe(
        false,
      );

      // Missing collection fails closed when userCollectionSlug is configured
      expect(resolveUserRoles(missingCollectionUser)).toEqual([]);
      expect(hasCapability(missingCollectionUser, "posts:write")).toBe(false);
      expect(requireAuth()({ req: { user: missingCollectionUser } } as never)).toBe(false);

      // Isolated createRbac with userCollectionSlug enforces collection on guards too
      const staffRbac = createRbac({
        roles: {
          admin: { capabilities: ["*"] },
        },
        superAdminRole: "admin",
        userCollectionSlug: "staff",
      });

      expect(
        staffRbac.requireAuth()({ req: { user: { id: "1", collection: "staff" } } } as never),
      ).toBe(true);
      expect(
        staffRbac.requireAuth()({ req: { user: { id: "1", collection: "users" } } } as never),
      ).toBe(false);
      expect(
        staffRbac.requireFieldAuth()({
          req: { user: { id: "1", collection: "customers" } },
        } as never),
      ).toBe(false);
      expect(staffRbac.hasCapability({ collection: "users", role: "admin" }, "any:action")).toBe(
        false,
      );
      expect(staffRbac.hasCapability({ collection: "staff", role: "admin" }, "any:action")).toBe(
        true,
      );
    });
  });
});
