import type { PayloadRequest } from "payload";

/**
Locale code for password validation messages (e.g. `"pt"`, `"en"`, `"es"`).
*/
export type PasswordLocale = string;

/**
Context supplied to every {@link PasswordRule} during validation.
*/
export interface PasswordRuleContext {
  /**
  Raw document data being validated (useful for personal-info checks).
  */
  data?: Record<string, unknown>;
  /**
  Incoming Payload request, when available.
  */
  req?: PayloadRequest;
}

/**
A single composable rule in a password policy.
*/
export interface PasswordRule {
  /**
  Predicate that returns `true` when the password satisfies the rule.
  */
  check: (password: string, context: PasswordRuleContext) => boolean;
  /**
  Localized error messages keyed by locale code.
  */
  messages: Record<string, string>;
}

/**
Options for building the standard password policy ruleset.
*/
export interface PasswordPolicyOptions {
  /**
  Minimum password length. Defaults to `12`.
  */
  minLength?: number;
  /**
  Maximum password length (helps prevent hashing DoS). Defaults to `128`.
  */
  maxLength?: number;
  /**
  Require at least one lowercase letter. Defaults to `true`.
  */
  requireLowercase?: boolean;
  /**
  Require at least one uppercase letter. Defaults to `true`.
  */
  requireUppercase?: boolean;
  /**
  Require at least one digit. Defaults to `true`.
  */
  requireNumber?: boolean;
  /**
  Require at least one special character. Defaults to `true`.
  */
  requireSpecialChar?: boolean;
  /**
  Reject passwords containing well-known common fragments. Defaults to `true`.
  */
  rejectCommonPasswords?: boolean;
  /**
  Reject structurally predictable passwords such as repeats, sequences, and keyboard runs. Defaults to `true`.
  */
  rejectWeakPatterns?: boolean;
  /**
  Reject passwords containing the user's name, email local part, or username. Defaults to `true`.
  */
  rejectPersonalInfo?: boolean;
  /**
  Document fields inspected by the personal-info rule. Defaults to `["email", "name", "username"]`.
  */
  personalInfoFields?: readonly string[];
  /**
  Additional rules appended after the built-in rules.
  */
  extraRules?: readonly PasswordRule[];
}

/**
Configuration options for {@link passwordPolicyPlugin}.
*/
export interface PasswordPolicyPluginOptions extends PasswordPolicyOptions {
  /**
  Whether the plugin is active. Defaults to `true`.
  */
  enabled?: boolean;
  /**
  Target collection slugs. When omitted, applies to all collections with `auth` enabled.
  */
  collections?: string[];
  /**
  Full custom ruleset. When provided, overrides built-in rule flags and `extraRules`.
  */
  passwordRules?: readonly PasswordRule[];
  /**
  Fallback locale for validation messages. Defaults to `"pt"`.
  */
  defaultLocale?: PasswordLocale;
  /**
  Custom locale resolver from the incoming Payload request.
  */
  resolveLocale?: (request: PayloadRequest) => PasswordLocale;
}
