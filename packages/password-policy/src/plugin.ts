import { type Config, type Plugin, ValidationError } from "payload";

import { buildPasswordRules } from "./rules";
import type { PasswordLocale, PasswordPolicyPluginOptions } from "./types";
import { createPasswordValidator } from "./validator";

/**
Payload CMS plugin that enforces a composable, localized password policy
on `auth` collections via a `beforeValidate` hook.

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

        return {
          ...collection,
          hooks: {
            ...collection.hooks,
            beforeValidate: [
              ...(collection.hooks?.beforeValidate ?? []),
              ({ data, req }) => {
                if (typeof data?.password === "string" && data.password.length > 0) {
                  const requestLocale = req?.locale?.split("-", 1)[0];
                  const locale: PasswordLocale =
                    resolveLocale?.(req) ?? (requestLocale === "en" ? "en" : defaultLocale);
                  const result = validate(data.password, { locale, context: { data, req } });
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
