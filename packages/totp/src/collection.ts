import type { CollectionConfig, Field, FieldAccess } from "payload";

import { COOKIE_VERIFIED_MFA_NAME, TOTP_ACCOUNT_FIELD, TOTP_FIELDS } from "./constants";
import { clearCookie, isSecureRequest } from "./endpoints";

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
Extends a Payload auth collection with TOTP fields, optional Admin UI account field,
and an `afterLogout` hook that clears the TOTP verification cookie.

@param collection - Existing Payload collection configuration.
@param options - Extension options.
@returns Enhanced collection configuration.
*/
export function extendUserCollection(
  collection: CollectionConfig,
  options: { includeAccountUi?: boolean } = {},
): CollectionConfig {
  const { includeAccountUi = true } = options;

  const totpFields: Field[] = [
    ...(includeAccountUi
      ? [
          {
            name: TOTP_FIELDS.accountUi,
            type: "ui" as const,
            admin: {
              components: {
                Field: TOTP_ACCOUNT_FIELD,
              },
            },
          },
        ]
      : []),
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
    hooks: {
      ...collection.hooks,
      afterLogin: [
        ...(collection.hooks?.afterLogin ?? []),
        async ({ req, user }) => {
          const failed = (user as { totpFailedAttempts?: unknown } | null)?.totpFailedAttempts;
          if (typeof failed === "number" && failed > 0 && user?.id) {
            await req.payload.update({
              collection: collection.slug as "users",
              id: user.id,
              overrideAccess: true,
              data: { [TOTP_FIELDS.failedAttempts]: 0 } as Record<string, unknown>,
              req,
            });
          }
          return user;
        },
      ],
      afterLogout: [
        ...(collection.hooks?.afterLogout ?? []),
        ({ req }) => {
          if (req.responseHeaders) {
            clearCookie(req.responseHeaders, COOKIE_VERIFIED_MFA_NAME, isSecureRequest(req));
          }
        },
      ],
    },
  };
}
