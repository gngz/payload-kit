export interface CategoryDefinition {
  id: "security" | "localization";
  labelEn: string;
  labelPt: string;
  descriptionEn: string;
  descriptionPt: string;
}

export const CATEGORIES: readonly CategoryDefinition[] = [
  {
    id: "security",
    labelEn: "Security & Access",
    labelPt: "Segurança e Acesso",
    descriptionEn: "Authentication, role-based capabilities, audit trails, and password policies.",
    descriptionPt:
      "Autenticação, capacidades por perfil, registos de auditoria e políticas de palavras-passe.",
  },
  {
    id: "localization",
    labelEn: "Localization",
    labelPt: "Localização",
    descriptionEn: "Admin UI language packs with regional terminology.",
    descriptionPt: "Pacotes de idioma e terminologia local para o painel Admin.",
  },
];

export type PluginId =
  "oidc" | "totp" | "rbac" | "audit-logs" | "password-policy" | "language-pt-pt";

export interface PluginSpec {
  id: PluginId;
  categoryId: CategoryDefinition["id"];
  labelEn: string;
  labelPt: string;
  pkg: string;
  exportsList: string;
  summaryEn: string;
  summaryPt: string;
  slug: string;
  importRaw: string;
  configRaw: string;
}

export const PLUGIN_SPECS: readonly PluginSpec[] = [
  {
    id: "oidc",
    categoryId: "security",
    labelEn: "OIDC & SSO",
    labelPt: "OIDC e SSO",
    pkg: "@payload-kit/oidc",
    exportsList: ". /rsc /client",
    summaryEn:
      "OpenID Connect Discovery, PKCE S256, JWKS verification with classical and post-quantum ML-DSA (RFC 9964) crypto-agility, verified-email linking, role mapping, and an RSC-safe Admin login button.",
    summaryPt:
      "OpenID Connect Discovery, PKCE S256, verificação JWKS com cripto-agilidade clássica e pós-quântica ML-DSA (RFC 9964), associação apenas com email verificado, mapeamento de perfis e botão de início de sessão Admin compatível com RSC.",
    slug: "plugins/oidc",
    importRaw: 'import { oidcPlugin } from "@payload-kit/oidc";',
    configRaw: `    oidcPlugin({
      enabled: Boolean(process.env.OIDC_ISSUER_URL && process.env.OIDC_CLIENT_ID),
      issuer: process.env.OIDC_ISSUER_URL,
      clientId: process.env.OIDC_CLIENT_ID,
      clientSecret: process.env.OIDC_CLIENT_SECRET,
      enableAdminSettingsGlobal: true,
      ui: { injection: "beforeLogin" },
      roleMapping: { claim: "groups", userField: "role", map: { admins: "admin" } },
    }),`,
  },
  {
    id: "totp",
    categoryId: "security",
    labelEn: "TOTP 2FA",
    labelPt: "TOTP 2FA",
    pkg: "@payload-kit/totp",
    exportsList: ". /rsc /client",
    summaryEn:
      "Zero-dependency RFC 6238 TOTP two-factor authentication working natively with Payload's Admin login UI, AES-256-GCM encrypted secrets, anti-replay protection, and single-use backup codes.",
    summaryPt:
      "Autenticação de dois fatores TOTP (RFC 6238) sem dependências externas, compatível nativamente com o login do painel Admin do Payload, segredos cifrados em AES-256-GCM, proteção anti-replay e códigos de recuperação de uso único.",
    slug: "plugins/totp",
    importRaw: 'import { totpPlugin } from "@payload-kit/totp";',
    configRaw: `    totpPlugin({
      issuer: "Acme CMS",
      userCollectionSlug: "users",
      enforce: false,
    }),`,
  },
  {
    id: "rbac",
    categoryId: "security",
    labelEn: "RBAC",
    labelPt: "RBAC",
    pkg: "@payload-kit/rbac",
    exportsList: ".",
    summaryEn:
      "Roles decoupled from atomic capabilities, with inheritance, wildcards, and in-memory Row-Level Security combinators.",
    summaryPt:
      "Perfis separados de capacidades atómicas, com herança, wildcards e combinadores Row-Level Security resolvidos em memória.",
    slug: "plugins/rbac",
    importRaw: 'import { rbacPlugin } from "@payload-kit/rbac";',
    configRaw: `    rbacPlugin({
      roles: {
        operator: { label: "Operator", capabilities: ["orders:read", "orders:update"] },
        admin: { label: "Admin", capabilities: ["*"] },
      },
      defaultRole: "operator",
      superAdminRole: "admin",
    }),`,
  },
  {
    id: "audit-logs",
    categoryId: "security",
    labelEn: "Audit Logs",
    labelPt: "Auditoria",
    pkg: "@payload-kit/audit-logs",
    exportsList: ".",
    summaryEn:
      "Read-only audit-logs collection recording create, update, delete, login, and logout events with field diffs, secret redaction, and scheduled pruning.",
    summaryPt:
      "Coleção audit-logs só de leitura que regista criação, edição, eliminação, início e fim de sessão com diffs de campos, ocultação de segredos e limpeza agendada.",
    slug: "plugins/audit-logs",
    importRaw: 'import { auditPlugin } from "@payload-kit/audit-logs";',
    configRaw: `    auditPlugin({
      collections: { orders: { trackDiff: true }, users: { excludeFields: ["password"] } },
      trackAuth: true,
      retention: { days: 90, job: { enabled: true, cron: "0 3 * * *" } },
    }),`,
  },
  {
    id: "password-policy",
    categoryId: "security",
    labelEn: "Password Policy",
    labelPt: "Palavras-passe",
    pkg: "@payload-kit/password-policy",
    exportsList: ".",
    summaryEn:
      "Offline password checks on Payload auth collections catching common passwords, keyboard runs, repeated blocks, and personal info.",
    summaryPt:
      "Validação offline de palavras-passe em coleções de autenticação contra palavras-passe comuns, sequências de teclado, blocos repetidos e dados pessoais.",
    slug: "plugins/password-policy",
    importRaw: 'import { passwordPolicyPlugin } from "@payload-kit/password-policy";',
    configRaw: `    passwordPolicyPlugin({
      collections: ["users"],
      minLength: 12,
      rejectCommonPasswords: true,
      rejectWeakPatterns: true,
    }),`,
  },
  {
    id: "language-pt-pt",
    categoryId: "localization",
    labelEn: "PT-PT",
    labelPt: "PT-PT",
    pkg: "@payload-kit/language-pt-pt",
    exportsList: ". /translations",
    summaryEn:
      "European Portuguese (pt-PT) Admin UI translations replacing Brazilian Portuguese defaults, with deep override support.",
    summaryPt:
      "Traduções em português europeu (pt-PT) para o painel Admin do Payload, substituindo o português do Brasil com suporte para overrides parciais.",
    slug: "plugins/language-pt-pt",
    importRaw: 'import { languagePtPtPlugin } from "@payload-kit/language-pt-pt";',
    configRaw: `    languagePtPtPlugin({ languageKey: "pt" }),`,
  },
];

const CATEGORY_MAP = new Map(CATEGORIES.map((category) => [category.id, category]));
const PLUGIN_MAP = new Map(PLUGIN_SPECS.map((plugin) => [plugin.id, plugin]));

export function getPluginDocsMeta(pluginId: string | undefined, locale: string) {
  if (!pluginId) return;
  const plugin = PLUGIN_MAP.get(pluginId as PluginId);
  if (!plugin) return;
  const category = CATEGORY_MAP.get(plugin.categoryId);
  return {
    pkg: plugin.pkg,
    categoryLabel: category ? (locale === "pt" ? category.labelPt : category.labelEn) : undefined,
  };
}
