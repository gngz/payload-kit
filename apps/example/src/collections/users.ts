import { createPasswordField } from "@payload-kit/password-policy";
import { createRoleField, requireAuth } from "@payload-kit/rbac";
import type { CollectionConfig } from "payload";

import { rbac, rbacOptions } from "../access/rbac";

export const Users: CollectionConfig = {
  slug: "users",
  admin: {
    useAsTitle: "email",
  },
  auth: true,
  access: {
    create: rbac.requireRole("admin"),
    read: requireAuth(),
    update: requireAuth(),
    delete: rbac.requireRole("admin"),
  },
  fields: [
    {
      name: "name",
      type: "text",
      label: { en: "Name", pt: "Nome" },
    },
    createRoleField(rbacOptions),
    createPasswordField(),
  ],
};
