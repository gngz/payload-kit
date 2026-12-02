import type { CollectionConfig, CollectionSlug } from "payload";

import { createPruneAuditLogsHandler } from "../endpoints/prune-endpoint";
import type { AuditPluginOptions } from "../types";
import { isDefaultAdminUser } from "../utils/access";

/**
Creates the Audit Logs CollectionConfig according to plugin options.

@param options - Plugin options used to configure the collection.
@returns Fully configured {@link CollectionConfig} for audit logs.
*/
export function createAuditLogsCollection(options: AuditPluginOptions = {}): CollectionConfig {
  const collectionSlug = options.collectionSlug || "audit-logs";
  const usersCollectionSlug = options.usersCollectionSlug || "users";

  return {
    slug: collectionSlug,
    labels: {
      singular: {
        en: "Audit Log",
        pt: "Registo de Auditoria",
      },
      plural: {
        en: "Audit Logs",
        pt: "Registos de Auditoria",
      },
    },
    admin: {
      ...(options.adminGroup !== undefined && { group: options.adminGroup }),
      useAsTitle: "summary",
      defaultColumns: ["summary", "action", "collectionName", "user", "createdAt"],
      description: {
        en: "Immutable chronological audit trail of administrative and system operations.",
        pt: "Registo cronológico imutável de operações administrativas e de sistema.",
      },
    },
    access: {
      // Direct creation from REST/GraphQL is disallowed; records are created via internal hooks
      create: () => false,
      // Default: accessible to authenticated administrators of the configured users collection
      read:
        options.access?.read ??
        (({ req: { user } }) => isDefaultAdminUser(user, usersCollectionSlug)),
      // Logs are strictly immutable
      update: () => false,
      // Default: append-only ledger, records cannot be deleted unless explicitly permitted
      delete: options.access?.delete ?? (() => false),
    },
    endpoints: [
      {
        path: "/prune",
        method: "post",
        handler: createPruneAuditLogsHandler(collectionSlug, options),
      },
    ],
    timestamps: true,
    fields: [
      {
        name: "action",
        type: "select",
        required: true,
        index: true,
        label: {
          en: "Action",
          pt: "Ação",
        },
        options: [
          { label: { en: "Create", pt: "Criação" }, value: "create" },
          { label: { en: "Update", pt: "Atualização" }, value: "update" },
          { label: { en: "Delete", pt: "Eliminação" }, value: "delete" },
          { label: { en: "Login", pt: "Início de Sessão" }, value: "login" },
          { label: { en: "Logout", pt: "Fim de Sessão" }, value: "logout" },
        ],
      },
      {
        name: "collectionName",
        type: "text",
        required: true,
        index: true,
        label: {
          en: "Collection",
          pt: "Coleção",
        },
      },
      {
        name: "documentId",
        type: "text",
        required: true,
        index: true,
        label: {
          en: "Document ID",
          pt: "ID do Documento",
        },
      },
      {
        name: "summary",
        type: "text",
        required: true,
        admin: {
          readOnly: true,
        },
        label: {
          en: "Summary",
          pt: "Resumo",
        },
      },
      {
        name: "user",
        type: "relationship",
        relationTo: usersCollectionSlug as CollectionSlug,
        index: true,
        label: {
          en: "User",
          pt: "Utilizador",
        },
      },
      {
        name: "userEmail",
        type: "text",
        label: {
          en: "User Email (Snapshot)",
          pt: "E-mail do Utilizador (Snapshot)",
        },
      },
      {
        name: "changes",
        type: "json",
        label: {
          en: "Changes (Diff)",
          pt: "Alterações (Diff)",
        },
      },
      {
        name: "snapshot",
        type: "json",
        label: {
          en: "Document Snapshot",
          pt: "Snapshot do Documento",
        },
      },
      {
        name: "metadata",
        type: "group",
        label: {
          en: "Request Metadata",
          pt: "Metadados do Pedido",
        },
        fields: [
          {
            name: "ip",
            type: "text",
            label: {
              en: "IP Address",
              pt: "Endereço IP",
            },
          },
          {
            name: "userAgent",
            type: "text",
            label: {
              en: "User Agent",
              pt: "Agente do Utilizador",
            },
          },
        ],
      },
    ],
  };
}
