# Security Policy

## Supported Versions

Security fixes are provided for the latest minor release of each published `@payload-kit/*` package:

| Package                        | Supported Versions | Payload CMS | Node.js  |
| ------------------------------ | ------------------ | ----------- | -------- |
| `@payload-kit/oidc`            | Latest minor       | `^3.43.0`   | `>=20.0` |
| `@payload-kit/rbac`            | Latest minor       | `^3.0.0`    | `>=20.0` |
| `@payload-kit/audit-logs`      | Latest minor       | `^3.0.0`    | `>=20.0` |
| `@payload-kit/password-policy` | Latest minor       | `^3.0.0`    | `>=20.0` |
| `@payload-kit/language-pt-pt`  | Latest minor       | `^3.0.0`    | `>=20.0` |

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues or discussions.

Report vulnerabilities privately via **GitHub Security Advisories**:
<https://github.com/gngz/payload-kit/security/advisories/new>

To help us triage quickly, include:

- Affected package name(s) and version(s)
- Minimal reproduction steps or proof of concept
- Impact assessment and any suggested mitigation

### Response & Disclosure Timeline

- **Acknowledgement**: within **72 hours** of submission.
- **Triage & status**: initial severity assessment and remediation plan within **7 days**.
- **Coordinated disclosure**: we will work with you to publish a fix and a GitHub Security Advisory (with CVE assignment when applicable) before public disclosure.

### Scope

- **In scope**: all published plugins under `packages/*` and shared bundled code under `internal/*`.
- **Out of scope**: vulnerabilities in upstream frameworks (`payload`, `next`, `react`), third-party OIDC identity providers, or host-application misconfigurations that override plugin defaults.

## Production Hardening Guidelines

Several security properties depend on how your Payload application and infrastructure are deployed:

### `@payload-kit/oidc`

- **HTTPS & `serverURL`**: always configure an `https://` `serverURL` in production so temporary SSO cookies use the `__Host-` prefix with `Secure`, `HttpOnly`, and `SameSite=Lax`, and OIDC discovery enforces HTTPS endpoints.
- **Verified emails**: keep `requireVerifiedEmail: true` (default) to prevent account takeover when linking existing local accounts by email.
- **Fail-closed role mapping**: when using `roleMapping.map`, omit `defaultRole` if users removed from all mapped IdP groups should be denied access instead of downgraded.
- **Multi-collection auth**: default access on the optional `sso-settings` global is scoped to admins of `userCollectionSlug`; preserve that collection check if you supply custom `settingsAccess`.

### `@payload-kit/rbac`

- **Protect role fields**: ensure your users collection restricts write access (`access.create` / `access.update`) on the role field so non-admin users cannot escalate their own roles.
- **Direct user capabilities**: `allowDirectUserCapabilities` defaults to `false`. Only enable it if the `capabilities` field on your users collection is strictly admin-only.
- **Super-admin bypass**: `superAdminRole` defaults to `"admin"` and bypasses capability checks. Set `superAdminRole: null` if you want `"admin"` to be governed solely by explicit capabilities.

### `@payload-kit/audit-logs`

- **Reverse proxies & client IP resolution**:
  - By default, client IP extraction inspects `x-forwarded-for` (first entry) and falls back to `x-real-ip`. Provider-specific headers such as `cf-connecting-ip` are **not** read by default because clients can spoof them outside that provider's network.
  - Resolved IPs are sanitized and validated via `node:net`'s `isIP`, and `User-Agent` headers are stripped of ASCII control characters and capped at 512 characters.
  - Match your deployment topology using `clientIpResolvers` (`cloudflare`, `vercel`, `fly`, `fastly`, `forwardedFor({ trustedHops })`, or `header(...)`) or a custom `resolveClientIp(req)` callback.
  - Ensure your edge proxy or load balancer strips or overwrites untrusted client-supplied forwarding headers before requests reach Payload, and do not rely on `metadata.ip` for access control or rate limiting unless your proxy layer enforces header sanitization.
- **Secret redaction**: `DEFAULT_SENSITIVE_FIELDS` strips common credentials, tokens, and Payload auth internals case-insensitively before diffing or snapshotting. Add project-specific secrets or PII fields to `globalExcludeFields` or per-collection `excludeFields`.
- **Immutability**: keep `access.delete` disabled (default) and prune historical records via `retention` or the admin-scoped `POST /api/<collectionSlug>/prune` endpoint.

### `@payload-kit/password-policy`

- Password validation runs offline without external API calls. Pair it with Payload's built-in `maxLoginAttempts` / `lockTime` settings and edge rate limiting on authentication endpoints.
