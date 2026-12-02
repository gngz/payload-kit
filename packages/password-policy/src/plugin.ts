import {
  type Config,
  type Field,
  type PayloadRequest,
  type Plugin,
  type TextFieldSingleValidation,
  ValidationError,
} from "payload";

import { buildPasswordRules } from "./rules";
import type { PasswordLocale, PasswordPolicyPluginOptions } from "./types";
import { createPasswordValidator } from "./validator";

function resolveRequestLocale(
  req: PayloadRequest | undefined,
  defaultLocale: PasswordLocale,
  resolveLocale?: PasswordPolicyPluginOptions["resolveLocale"],
): PasswordLocale {
  const customLocale = req ? resolveLocale?.(req) : undefined;
  if (customLocale) return customLocale;

  const rawLocale =
    req?.i18n?.language ?? (typeof req?.locale === "string" ? req.locale : undefined);
  const normalized = rawLocale?.trim().toLowerCase().split(/[-_]/, 1)[0];
  return normalized || defaultLocale;
}

function attachPasswordFieldValidator(
  fields: Field[],
  validatePassword: TextFieldSingleValidation,
): Field[] {
  let hasPasswordField = false;

  const updatedFields: Field[] = fields.map((field): Field => {
    if ("name" in field && field.name === "password" && field.type === "text" && !field.hasMany) {
      hasPasswordField = true;
      const existingValidate = field.validate;
      const combinedValidate: TextFieldSingleValidation = async (value, options) => {
        const policyResult = validatePassword(value, options);
        if (policyResult !== true) {
          return policyResult;
        }
        if (existingValidate) {
          return existingValidate(value, options);
        }
        return true;
      };
      return {
        ...field,
        validate: combinedValidate,
      };
    }
    return field;
  });

  if (hasPasswordField) {
    return updatedFields;
  }

  return [
    ...updatedFields,
    {
      name: "password",
      type: "text",
      hasMany: false,
      hidden: true,
      virtual: true,
      validate: validatePassword,
    },
  ];
}

function createPasswordFieldValidator(
  validate: ReturnType<typeof createPasswordValidator>,
  defaultLocale: PasswordLocale,
  resolveLocale?: PasswordPolicyPluginOptions["resolveLocale"],
): TextFieldSingleValidation {
  return (value, fieldOptions) => {
    if (typeof value !== "string" || value.length === 0) {
      return true;
    }
    const req = fieldOptions?.req;
    if (req?.context?.skipPasswordPolicy === true) {
      return true;
    }
    const locale = resolveRequestLocale(req, defaultLocale, resolveLocale);
    const userRecord =
      req?.user && typeof req.user === "object"
        ? (req.user as unknown as Record<string, unknown>)
        : undefined;
    const siblingData =
      fieldOptions?.siblingData && typeof fieldOptions.siblingData === "object"
        ? (fieldOptions.siblingData as Record<string, unknown>)
        : undefined;
    const mergedData = {
      ...userRecord,
      ...siblingData,
      ...(fieldOptions?.data as Record<string, unknown> | undefined),
      password: value,
    };
    return validate(value, { locale, context: { data: mergedData, req } });
  };
}

/**
Payload CMS plugin that enforces a composable, localized password policy
on `auth` collections via both a `beforeValidate` hook and a `password` field
validator (covering `create`, `update`, and `resetPassword`).

@param options - Optional plugin configuration.
@returns A Payload {@link Plugin}.
*/
export function passwordPolicyPlugin(options: PasswordPolicyPluginOptions = {}): Plugin {
  const {
    enabled = true,
    collections: targetCollections,
    passwordRules,
    defaultLocale = "pt",
    resolveLocale,
    ...policyOptions
  } = options;

  const rules = passwordRules ?? buildPasswordRules(policyOptions);
  const validate = createPasswordValidator(rules, defaultLocale);
  const targetSlugs = targetCollections ? new Set(targetCollections) : undefined;

  return (incomingConfig: Config): Config => {
    if (!enabled) return incomingConfig;

    return {
      ...incomingConfig,
      collections: (incomingConfig.collections ?? []).map((collection) => {
        if (!collection.auth) return collection;
        if (targetSlugs && !targetSlugs.has(collection.slug)) {
          return collection;
        }

        const validatePasswordField = createPasswordFieldValidator(
          validate,
          defaultLocale,
          resolveLocale,
        );

        return {
          ...collection,
          fields: attachPasswordFieldValidator(collection.fields ?? [], validatePasswordField),
          hooks: {
            ...collection.hooks,
            beforeValidate: [
              ...(collection.hooks?.beforeValidate ?? []),
              ({ context, data, originalDoc, req }) => {
                if (
                  context?.skipPasswordPolicy === true ||
                  req?.context?.skipPasswordPolicy === true
                ) {
                  return data;
                }
                if (typeof data?.password === "string" && data.password.length > 0) {
                  const locale = resolveRequestLocale(req, defaultLocale, resolveLocale);
                  const mergedData = {
                    ...(originalDoc as Record<string, unknown> | undefined),
                    ...data,
                  };
                  const result = validate(data.password, {
                    locale,
                    context: { data: mergedData, req },
                  });
                  if (result !== true) {
                    throw new ValidationError({
                      collection: collection.slug,
                      errors: [{ path: "password", message: result }],
                    });
                  }
                }
                return data;
              },
            ],
          },
        };
      }),
    };
  };
}
