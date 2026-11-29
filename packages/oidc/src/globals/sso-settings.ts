import type { Access, GlobalConfig } from "payload";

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
Options for creating the optional `sso-settings` Payload Global.
*/
export interface CreateSsoSettingsGlobalOptions {
  adminGroupName?: string | Record<string, string>;
  rolesField?: string;
  isAutoCreateUserDefault?: boolean;
  settingsAccess?: {
    read?: Access;
    update?: Access;
  };
}

/**
Creates the optional Payload CMS Global for managing SSO settings directly from the Admin panel.

@param options - Configuration options for the `sso-settings` Global.
@returns Configured GlobalConfig.
*/
export function createSsoSettingsGlobal(
  options: CreateSsoSettingsGlobalOptions = {},
): GlobalConfig {
  const {
    adminGroupName = "Administration",
    rolesField = "role",
    isAutoCreateUserDefault = false,
    settingsAccess,
  } = options;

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
      read: settingsAccess?.read ?? (({ req: { user } }) => isAdminUser(user, rolesField)),
      update: settingsAccess?.update ?? (({ req: { user } }) => isAdminUser(user, rolesField)),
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
