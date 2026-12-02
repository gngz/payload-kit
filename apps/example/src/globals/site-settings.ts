import type { GlobalConfig } from "payload";

import { rbac } from "../access/rbac";

export const SiteSettings: GlobalConfig = {
  slug: "site-settings",
  label: { en: "Site Settings", pt: "Definições do Site" },
  access: {
    read: rbac.requireCapability("settings:read"),
    update: rbac.requireRole("admin"),
  },
  fields: [
    {
      name: "siteName",
      type: "text",
      defaultValue: "Payload Kit Example",
      label: { en: "Site Name", pt: "Nome do Site" },
    },
    {
      name: "maintenanceMode",
      type: "checkbox",
      defaultValue: false,
      label: { en: "Maintenance Mode", pt: "Modo de Manutenção" },
    },
  ],
};
