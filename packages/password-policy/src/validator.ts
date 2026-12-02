import type { PasswordLocale, PasswordRule, PasswordRuleContext } from "./types";

/**
Creates a password validator function from an ordered list of {@link PasswordRule}s.

@param rules - Policy rules evaluated in order; evaluation stops at the first failure.
@param fallbackLocale - Locale used when a rule has no message for the requested locale.
@returns A validator returning `true` when all rules pass, or the first failing rule's message.
*/
export function createPasswordValidator(
  rules: readonly PasswordRule[],
  fallbackLocale: PasswordLocale = "pt",
): (
  password: string,
  options?: { locale?: PasswordLocale; context?: PasswordRuleContext },
) => true | string {
  return (
    password: string,
    options: { locale?: PasswordLocale; context?: PasswordRuleContext } = {},
  ) => {
    const { locale = fallbackLocale, context = {} } = options;
    const failedRule = rules.find((rule) => !rule.check(password, context));
    if (!failedRule) {
      return true;
    }

    const localizedMessage = Object.hasOwn(failedRule.messages, locale)
      ? failedRule.messages[locale]
      : undefined;
    const fallbackMessage = Object.hasOwn(failedRule.messages, fallbackLocale)
      ? failedRule.messages[fallbackLocale]
      : undefined;

    return (
      localizedMessage ??
      fallbackMessage ??
      Object.values(failedRule.messages)[0] ??
      "Invalid password."
    );
  };
}
