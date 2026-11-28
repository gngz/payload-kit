import type { GlobalConfig } from "payload";

import { SSO_SETTINGS_GLOBAL_SLUG } from "../constants";

function isAdminUser(user: unknown, rolesField = "role"): boolean {
  if (!user || typeof user !== "object") {
    return false;
  }

  const record = user as Record<string, unknown>;
  const candidate = Object.hasOwn(record, rolesField)
    ? record[rolesField]
    : (record.role ?? record.roles);

  return Array.isArray(candidate) ? candidate.includes("admin") : candidate === "admin";
}

/**
Creates the optional Payload CMS Global for managing SSO settings directly from the Admin panel.

@param adminGroupName - Admin navigation group name (defaults to `'Administration'`).
@param rolesField - Field name storing user role(s) for admin access checks.
@param isAutoCreateUserDefault - Default value for `autoCreateUser` aligned with plugin options.
@returns Configured GlobalConfig.
*/
export function createSsoSettingsGlobal(
  adminGroupName: string | Record<string, string> = "Administration",
  rolesField = "role",
  isAutoCreateUserDefault = false,
): GlobalConfig {
  return {
    slug: SSO_SETTINGS_GLOBAL_SLUG,
    label: {
      en: "SSO / OIDC Settings",
      pt: "Definições de SSO / OIDC",
    },
    admin: {
      group: adminGroupName,
    },
    access: {
      read: ({ req: { user } }) => isAdminUser(user, rolesField),
      update: ({ req: { user } }) => isAdminUser(user, rolesField),
    },
    fields: [
      {
        name: "enabled",
        type: "checkbox",
        defaultValue: true,
        label: {
          en: "Enable SSO Login",
          pt: "Ativar Início de Sessão SSO",
        },
      },
      {
        type: "row",
        fields: [
          {
            name: "buttonLabelPt",
            type: "text",
            admin: {
              placeholder: "Login com SSO",
            },
            label: {
              en: "Button Label (PT)",
              pt: "Texto do Botão (PT)",
            },
          },
          {
            name: "buttonLabelEn",
            type: "text",
            admin: {
              placeholder: "Login with SSO",
            },
            label: {
              en: "Button Label (EN)",
              pt: "Texto do Botão (EN)",
            },
          },
        ],
      },
      {
        name: "autoCreateUser",
        type: "checkbox",
        defaultValue: isAutoCreateUserDefault,
        label: {
          en: "Auto-provision new users on first login",
          pt: "Criar utilizadores automaticamente no primeiro acesso",
        },
      },
      {
        name: "groupMappings",
        type: "array",
        label: {
          en: "Group to Role Mappings",
          pt: "Mapeamento de Grupos para Funções",
        },
        labels: {
          singular: { en: "Mapping", pt: "Mapeamento" },
          plural: { en: "Mappings", pt: "Mapeamentos" },
        },
        fields: [
          {
            type: "row",
            fields: [
              {
                name: "oidcGroup",
                type: "text",
                required: true,
                label: {
                  en: "OIDC Group Name",
                  pt: "Nome do Grupo no OIDC",
                },
              },
              {
                name: "mappedRole",
                type: "text",
                required: true,
                label: {
                  en: "Target Role",
                  pt: "Função de Destino",
                },
              },
            ],
          },
        ],
      },
    ],
  };
}
