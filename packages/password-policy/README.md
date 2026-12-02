# @payload-kit/password-policy

Password policy plugin for Payload CMS. Enforces composable, localized password rules on `auth` collections through both a `beforeValidate` hook and a `password` field validator (covering `create`, `update`, and `resetPassword`).

## Installation

```bash
pnpm add @payload-kit/password-policy
```

Peer dependency: `payload` (`^3.0.0`).

## Usage

Register `passwordPolicyPlugin` in `payload.config.ts`:

```ts
import { buildConfig } from "payload";
import { passwordPolicyPlugin } from "@payload-kit/password-policy";

export default buildConfig({
  plugins: [
    passwordPolicyPlugin({
      minLength: 12,
      maxLength: 128,
      defaultLocale: "en",
    }),
  ],
});
```

## Configuration options

| Option                  | Type                              | Default                         | Description                                                                                                                           |
| :---------------------- | :-------------------------------- | :------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------ |
| `enabled`               | `boolean`                         | `true`                          | Enables or disables the plugin. When `false`, returns the config unchanged.                                                           |
| `collections`           | `string[]`                        | all `auth` collections          | Target collection slugs. When omitted, applies to every collection with `auth` enabled.                                               |
| `minLength`             | `number`                          | `12`                            | Minimum password length.                                                                                                              |
| `maxLength`             | `number`                          | `128`                           | Maximum password length.                                                                                                              |
| `requireLowercase`      | `boolean`                         | `true`                          | Requires at least one lowercase letter.                                                                                               |
| `requireUppercase`      | `boolean`                         | `true`                          | Requires at least one uppercase letter.                                                                                               |
| `requireNumber`         | `boolean`                         | `true`                          | Requires at least one digit.                                                                                                          |
| `requireSpecialChar`    | `boolean`                         | `true`                          | Requires at least one non-alphanumeric character.                                                                                     |
| `rejectCommonPasswords` | `boolean`                         | `true`                          | Rejects common password fragments, including leetspeak variants (`P@ssw0rd`).                                                         |
| `rejectWeakPatterns`    | `boolean`                         | `true`                          | Rejects repeated runs (`aaaa`), sequences (`1234`, `wxyz`), keyboard runs (`qwerty`, `azerty`), and repeated blocks (`Ab1!Ab1!Ab1!`). |
| `rejectPersonalInfo`    | `boolean`                         | `true`                          | Rejects passwords containing the user's name, email local part, or username.                                                          |
| `personalInfoFields`    | `string[]`                        | `["email", "name", "username"]` | Document fields checked by the personal-info rule.                                                                                    |
| `extraRules`            | `readonly PasswordRule[]`         | `undefined`                     | Additional rules appended after the built-in rules. Each rule receives `(password, context)` with `context.data`.                     |
| `passwordRules`         | `readonly PasswordRule[]`         | `undefined`                     | Custom ruleset that replaces the built-in flags and `extraRules`.                                                                     |
| `defaultLocale`         | `string`                          | `"pt"`                          | Fallback locale when a rule has no message for the resolved request locale.                                                           |
| `resolveLocale`         | `(req: PayloadRequest) => string` | `undefined`                     | Custom locale resolver for validation error messages.                                                                                 |

## Behavior and gotchas

- All checks run offline with no external API calls.
- Common-password matching normalizes case, accents, and separators.
- Weak-pattern detection catches 3+ identical consecutive characters, 4+ sequential letters or digits, QWERTY and AZERTY keyboard runs, and blocks repeated 3 or more times.
- The personal-info check ignores email domains (preventing false positives on shared company domains) and tokens shorter than 4 characters.
- Validation runs only when a password is created, changed, or reset; existing stored credentials are left untouched.
- If you place a custom `password` field inside layout containers (`tabs`, `row`, or `collapsible`), the plugin does not auto-attach its field-level validator to nested fields—use `createPasswordField(options, overrides?)` so `resetPassword` and the Admin UI enforce the exact same policy.
- `defaultLocale` defaults to `"pt"`. Set `defaultLocale: "en"` for English-first projects.

## Exports

`passwordPolicyPlugin`, `createPasswordField`, `buildPasswordRules`, `createPasswordValidator`, `validatePassword`, `DEFAULT_PASSWORD_RULES`, `PASSWORD_MIN_LENGTH`, `PASSWORD_MAX_LENGTH`, and types `PasswordLocale`, `PasswordPolicyOptions`, `PasswordPolicyPluginOptions`, `PasswordRule`, `PasswordRuleContext`.

## License

MIT
