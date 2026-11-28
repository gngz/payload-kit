# payload-plugin-password-policy

Self-contained Payload CMS plugin that enforces a composable, localized password policy on `auth` collections via `beforeValidate`.

## Usage

```ts
import { passwordPolicyPlugin } from "./plugins/payload-plugin-password-policy/src";

export const plugins = [
  passwordPolicyPlugin({
    minLength: 12,
    maxLength: 128,
  }),
];
```

## Options

- `enabled` (`boolean`, default `true`): Enables or disables the plugin.
- `collections` (`string[]`, optional): Target collection slugs. When omitted, applies to all collections with `auth` enabled.
- `minLength` (`number`, default `12`): Minimum password length.
- `maxLength` (`number`, default `128`): Maximum password length.
- `requireLowercase` / `requireUppercase` / `requireNumber` / `requireSpecialChar` (`boolean`, default `true`): Toggle individual built-in rules.
- `rejectCommonPasswords` (`boolean`, default `true`): Reject well-known common password fragments, including leetspeak variants (`P@ssw0rd`).
- `rejectWeakPatterns` (`boolean`, default `true`): Reject structurally predictable passwords such as repeated characters (`aaaaaaaa`), sequences (`1234`, `wxyz`), keyboard runs (`erty`), and repeated blocks (`Ab1!Ab1!Ab1!`).
- `rejectPersonalInfo` (`boolean`, default `true`): Reject passwords containing the user's name, email local part, or username.
- `personalInfoFields` (`string[]`, default `["email", "name", "username"]`): Fields inspected by the personal-info rule.
- `extraRules` (`readonly PasswordRule[]`, optional): Additional rules appended after the built-in rules. Each rule receives `(password, context)`, where `context.data` exposes the document being validated.
- `passwordRules` (`readonly PasswordRule[]`, optional): Full custom ruleset overriding the built-in flags and `extraRules`.
- `defaultLocale` (`string`, default `"pt"`): Fallback locale when a rule has no message for the resolved locale.
- `resolveLocale` (`(req: PayloadRequest) => string`, optional): Custom locale resolver from the incoming request.

## Hardening notes

- Common-password matching is fully offline (no external API calls) and case/accent/separator insensitive.
- Weak-pattern detection is structural and offline: it catches repeated runs (3+ identical characters), letter or digit sequences of 4+, English/QWERTY and AZERTY keyboard runs, and blocks repeated three or more times.
- The personal-info rule ignores email domains, so shared company domains do not create false positives. Tokens shorter than four characters are ignored.
- The policy applies when a password is created, changed, or reset. Existing credentials are not re-validated retroactively.
