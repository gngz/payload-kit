import { createRbac, type RbacPluginOptions } from "@payload-kit/rbac";

export const rbacOptions = {
  roles: {
    admin: {
      capabilities: ["*"] as const,
      label: { en: "Administrator", pt: "Administrador" },
    },
    editor: {
      capabilities: ["posts:create", "posts:read", "posts:update", "settings:read"] as const,
      label: { en: "Editor", pt: "Editor" },
    },
    viewer: {
      capabilities: ["posts:read"] as const,
      label: { en: "Viewer", pt: "Leitor" },
    },
  },
  defaultRole: "viewer" as const,
  superAdminRole: "admin" as const,
} satisfies RbacPluginOptions;

export const rbac = createRbac(rbacOptions);
