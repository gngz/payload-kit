# `@payload-kit/password-policy`

Offline, localized password validation plugin for Payload CMS auth collections with built-in length, character class, common-fragment, weak-pattern, and personal-info checks.

## Install

```bash
pnpm add @payload-kit/password-policy
```

Peer dependencies: `payload ^3.0.0`.

## Minimal configuration

```ts
import { buildConfig } from "payload";
import { passwordPolicyPlugin } from "@payload-kit/password-policy";

export default buildConfig({
  plugins: [
    passwordPolicyPlugin({
      minLength: 12,
      defaultLocale: "en",
    }),
  ],
});
```

When `collections` is omitted, the plugin attaches password validation to every collection with `auth` enabled.

## Plugin options (`PasswordPolicyPluginOptions`)

| Option                  | Type                                          | Default                         | Notes                                                              |
| ----------------------- | --------------------------------------------- | ------------------------------- | ------------------------------------------------------------------ |
| `enabled`               | `boolean`                                     | `true`                          | Set to `false` to disable the plugin                               |
| `collections`           | `string[]`                                    | all auth collections            | Limit validation to specific auth collection slugs                 |
| `minLength`             | `number`                                      | `12`                            | Minimum password length                                            |
| `maxLength`             | `number`                                      | `128`                           | Maximum password length (prevents hashing DoS)                     |
| `requireLowercase`      | `boolean`                                     | `true`                          | Require at least one lowercase letter                              |
| `requireUppercase`      | `boolean`                                     | `true`                          | Require at least one uppercase letter                              |
| `requireNumber`         | `boolean`                                     | `true`                          | Require at least one digit                                         |
| `requireSpecialChar`    | `boolean`                                     | `true`                          | Require at least one special character                             |
| `rejectCommonPasswords` | `boolean`                                     | `true`                          | Reject common password fragments (including leetspeak variants)    |
| `rejectWeakPatterns`    | `boolean`                                     | `true`                          | Reject repeats, sequences, and keyboard runs                       |
| `rejectPersonalInfo`    | `boolean`                                     | `true`                          | Reject passwords containing values from `personalInfoFields`       |
| `personalInfoFields`    | `readonly string[]`                           | `["email", "name", "username"]` | Document fields checked by the personal-info rule                  |
| `extraRules`            | `readonly PasswordRule[]`                     | `undefined`                     | Custom rules appended after the built-in rules                     |
| `passwordRules`         | `readonly PasswordRule[]`                     | `undefined`                     | Full custom ruleset; overrides all built-in flags and `extraRules` |
| `defaultLocale`         | `PasswordLocale` (`string`)                   | `"pt"`                          | Fallback locale for validation error messages                      |
| `resolveLocale`         | `(request: PayloadRequest) => PasswordLocale` | `undefined`                     | Custom locale resolver from the incoming request                   |

## Custom rules

Each `PasswordRule` has a `check(password, context)` predicate (returning `true` when valid) and a `messages` map keyed by locale:

```ts
passwordPolicyPlugin({
  defaultLocale: "en",
  extraRules: [
    {
      check: (password) => !password.toLowerCase().includes("acme"),
      messages: {
        en: "Password cannot contain the company name.",
        pt: "A palavra-passe não pode conter o nome da empresa.",
      },
    },
  ],
});
```

## Bypassing validation

Pass `context: { skipPasswordPolicy: true }` on Local API calls (such as seed scripts, migrations, or SSO auto-provisioning) to bypass password policy validation.

## Additional exports

- `createPasswordField(options?, overrides?)`: **Required** when placing a custom `password` field inside layout containers (`tabs`, `row`, `collapsible`), because the plugin does not auto-attach its field validator to nested fields (without it, `resetPassword` bypasses policy validation).
- `buildPasswordRules`, `validatePassword`, `createPasswordValidator`
- `DEFAULT_PASSWORD_RULES`, `PASSWORD_MIN_LENGTH` (`12`), `PASSWORD_MAX_LENGTH` (`128`)
- Types: `PasswordLocale`, `PasswordPolicyOptions`, `PasswordPolicyPluginOptions`, `PasswordRule`, `PasswordRuleContext`
