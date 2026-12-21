import type { CollectionConfig, Field, FieldAccess } from "payload";

import { TOTP_FIELDS } from "./constants";

const denyAccess: FieldAccess = () => false;

const hiddenPrivateAccess = {
  read: denyAccess,
  create: denyAccess,
  update: denyAccess,
};

const readOnlyAccess = {
  create: denyAccess,
  update: denyAccess,
};

/**
Extends a Payload auth collection with TOTP two-factor authentication fields.
Sensitive fields (`totpSecret`, `totpBackupCodes`, `totpLastUsedCounter`) are hidden
and fail-closed (`read`/`create`/`update` denied via API; only mutated internally with
`overrideAccess: true`).

@param collection - Existing Payload collection configuration.
@returns Enhanced collection configuration with TOTP fields appended.
*/
export function extendUserCollection(collection: CollectionConfig): CollectionConfig {
  const totpFields: Field[] = [
    {
      name: TOTP_FIELDS.enabled,
      type: "checkbox",
      defaultValue: false,
      access: readOnlyAccess,
      admin: {
        position: "sidebar",
        readOnly: true,
        description: {
          en: "Indicates whether TOTP two-factor authentication is active for this user",
          pt: "Indica se a autenticação de dois fatores (TOTP) está ativa para este utilizador",
        },
      },
      label: {
        en: "TOTP Enabled",
        pt: "TOTP Ativo",
      },
    },
    {
      name: TOTP_FIELDS.verifiedAt,
      type: "date",
      access: readOnlyAccess,
      admin: {
        position: "sidebar",
        readOnly: true,
        date: {
          displayFormat: "dd/MM/yyyy HH:mm:ss",
        },
      },
      label: {
        en: "TOTP Enrolled At",
        pt: "TOTP Ativado Em",
      },
    },
    {
      name: TOTP_FIELDS.secret,
      type: "text",
      access: hiddenPrivateAccess,
      admin: {
        hidden: true,
      },
    },
    {
      name: TOTP_FIELDS.backupCodes,
      type: "json",
      access: hiddenPrivateAccess,
      admin: {
        hidden: true,
      },
    },
    {
      name: TOTP_FIELDS.lastUsedCounter,
      type: "number",
      access: hiddenPrivateAccess,
      admin: {
        hidden: true,
      },
    },
    {
      name: TOTP_FIELDS.failedAttempts,
      type: "number",
      defaultValue: 0,
      access: hiddenPrivateAccess,
      admin: {
        hidden: true,
      },
    },
    {
      name: TOTP_FIELDS.challengeNonce,
      type: "text",
      access: hiddenPrivateAccess,
      admin: {
        hidden: true,
      },
    },
  ];

  const existingFieldNames = new Set(
    collection.fields.map((field) => ("name" in field ? field.name : undefined)),
  );
  const fieldsToAdd = totpFields.filter(
    (field) => "name" in field && !existingFieldNames.has(field.name),
  );

  return {
    ...collection,
    fields: [...collection.fields, ...fieldsToAdd],
  };
}
