import type { CollectionConfig, Field, FieldAccess } from "payload";

const denyFieldWrite: FieldAccess = () => false;

const readOnlyFieldAccess = {
  create: denyFieldWrite,
  update: denyFieldWrite,
};

/**
Extends the user collection with OIDC identification and auditing fields.

@param collection - Existing collection configuration.
@returns Enhanced collection configuration.
*/
export function extendUserCollection(collection: CollectionConfig): CollectionConfig {
  const oidcFields: Field[] = [
    {
      name: "oidcSub",
      type: "text",
      index: true,
      access: readOnlyFieldAccess,
      admin: {
        position: "sidebar",
        readOnly: true,
        description: {
          en: "Unique Subject Identifier from the OIDC Identity Provider",
          pt: "Identificador único (sub) do fornecedor OIDC",
        },
      },
      label: {
        en: "OIDC Subject",
        pt: "Identificador OIDC",
      },
    },
    {
      name: "authProvider",
      type: "select",
      defaultValue: "local",
      access: readOnlyFieldAccess,
      options: [
        { label: { en: "Local Credentials", pt: "Credenciais Locais" }, value: "local" },
        { label: { en: "OIDC / SSO", pt: "OIDC / SSO" }, value: "oidc" },
      ],
      admin: {
        position: "sidebar",
        readOnly: true,
      },
      label: {
        en: "Auth Provider",
        pt: "Método de Autenticação",
      },
    },
    {
      name: "lastOidcLogin",
      type: "date",
      access: readOnlyFieldAccess,
      admin: {
        position: "sidebar",
        readOnly: true,
        date: {
          displayFormat: "dd/MM/yyyy HH:mm:ss",
        },
      },
      label: {
        en: "Last SSO Login",
        pt: "Último Acesso SSO",
      },
    },
  ];

  // Avoid duplicate field injection if already present
  const existingFieldNames = new Set(
    collection.fields.map((field) => ("name" in field ? field.name : undefined)),
  );
  const fieldsToAdd = oidcFields.filter(
    (field) => "name" in field && !existingFieldNames.has(field.name),
  );

  return {
    ...collection,
    fields: [...collection.fields, ...fieldsToAdd],
  };
}
