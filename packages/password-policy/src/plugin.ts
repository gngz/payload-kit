import {
  type Config,
  type Field,
  flattenTopLevelFields,
  type PayloadRequest,
  type Plugin,
  type TextField,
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

function combinePasswordValidators(
  policyValidate: TextFieldSingleValidation,
  existingValidate?: TextFieldSingleValidation,
): TextFieldSingleValidation {
  if (!existingValidate) {
    return policyValidate;
  }

  return async (value, options) => {
    const policyResult = policyValidate(value, options);
    return policyResult === true ? existingValidate(value, options) : policyResult;
  };
}

function isUpdatingOwnDocument(
  userRecord: Record<string, unknown> | undefined,
  fieldOptions: Parameters<TextFieldSingleValidation>[1],
  collectionSlug?: string,
): boolean {
  const targetId = fieldOptions?.id;
  const actorId = userRecord?.id;
  if (
    targetId === undefined ||
    targetId === null ||
    actorId === undefined ||
    actorId === null ||
    fieldOptions?.operation !== "update" ||
    String(actorId) !== String(targetId)
  ) {
    return false;
  }

  const actorCollection =
    userRecord &&
    Object.hasOwn(userRecord, "collection") &&
    typeof userRecord.collection === "string"
      ? userRecord.collection
      : undefined;
  const targetCollection = collectionSlug ?? fieldOptions?.collectionSlug;

  return !actorCollection || !targetCollection || actorCollection === targetCollection;
}

type PasswordFieldOverrides = Partial<
  Omit<Extract<TextField, { hasMany?: false }>, "name" | "type" | "hasMany">
>;

function resolvePasswordPolicy(options: PasswordPolicyPluginOptions) {
  const { defaultLocale = "pt", resolveLocale, passwordRules, ...policyOptions } = options;
  const rules = passwordRules ?? buildPasswordRules(policyOptions);
  const validate = createPasswordValidator(rules, defaultLocale);
  return { defaultLocale, resolveLocale, validate };
}

function buildDefaultPasswordField(
  validatePassword: TextFieldSingleValidation,
  overrides?: PasswordFieldOverrides,
): TextField {
  return {
    hidden: true,
    virtual: true,
    ...overrides,
    name: "password",
    type: "text",
    hasMany: false,
    validate: combinePasswordValidators(validatePassword, overrides?.validate),
  };
}

/**
Creates a pre-configured Payload `password` field with the password policy validator attached.
Use this factory when placing a custom `password` field inside layout containers
(`tabs`, `row`, or `collapsible`) so `resetPassword` and Admin UI share the exact same policy.

@param options - Password policy options (rules, locale, etc.).
@param overrides - Optional Payload `TextField` overrides (e.g. `admin`, `label`, `validate`).
@returns A Payload `TextField` named `"password"`.
*/
export function createPasswordField(
  options: PasswordPolicyPluginOptions = {},
  overrides?: PasswordFieldOverrides,
): TextField {
  const { defaultLocale, resolveLocale, validate } = resolvePasswordPolicy(options);
  const validatePassword = createPasswordFieldValidator(validate, defaultLocale, resolveLocale);
  return buildDefaultPasswordField(validatePassword, overrides);
}

function attachPasswordFieldValidator(
  fields: Field[],
  validatePassword: TextFieldSingleValidation,
): Field[] {
  const existingTopLevelIndex = fields.findIndex(
    (field) =>
      "name" in field && field.name === "password" && field.type === "text" && !field.hasMany,
  );

  if (existingTopLevelIndex !== -1) {
    return fields.map((field, index) =>
      index === existingTopLevelIndex && field.type === "text" && !field.hasMany
        ? { ...field, validate: combinePasswordValidators(validatePassword, field.validate) }
        : field,
    );
  }

  // If the user already placed a `password` field inside layout containers (e.g. via `createPasswordField`),
  // avoid appending a duplicate virtual field at the root.
  const hasNestedPasswordField = flattenTopLevelFields(fields).some(
    (field) => "name" in field && field.name === "password",
  );
  return hasNestedPasswordField ? fields : [...fields, buildDefaultPasswordField(validatePassword)];
}

function createPasswordFieldValidator(
  validate: ReturnType<typeof createPasswordValidator>,
  defaultLocale: PasswordLocale,
  resolveLocale?: PasswordPolicyPluginOptions["resolveLocale"],
  collectionSlug?: string,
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
    const isSelfUpdate = isUpdatingOwnDocument(userRecord, fieldOptions, collectionSlug);
    const siblingData =
      fieldOptions?.siblingData && typeof fieldOptions.siblingData === "object"
        ? (fieldOptions.siblingData as Record<string, unknown>)
        : undefined;
    const mergedData = {
      ...(isSelfUpdate && userRecord),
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
  const { enabled = true, collections: targetCollections } = options;
  const { defaultLocale, resolveLocale, validate } = resolvePasswordPolicy(options);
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
          collection.slug,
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
