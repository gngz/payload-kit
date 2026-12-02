# Security Policy

## Supported Versions

Security fixes are provided for the latest minor release of each `@payload-kit/*` package targeting Payload CMS.

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities (especially for `@payload-kit/oidc`, `@payload-kit/rbac`, `@payload-kit/password-policy`, or `@payload-kit/audit-logs`).

Instead, report vulnerabilities privately via GitHub Security Advisories:
https://github.com/gngz/payload-kit/security/advisories/new

Include:

- Affected package name and version
- Steps to reproduce or proof of concept
- Potential impact and any suggested mitigation

You will receive an acknowledgement within 72 hours.

## Known Deployment Considerations

### Reverse Proxies & Client IP Resolution (`@payload-kit/audit-logs`)

Client IP extraction in `@payload-kit/audit-logs` (`getClientIp`) inspects `cf-connecting-ip`, `x-forwarded-for`, and `x-real-ip` in that order. Reverse-proxy header trust and IP spoofing hardening are intentionally tracked as a separate concern because safe client IP resolution depends on your deployment topology:

- Ensure your edge proxy or load balancer (Cloudflare, Nginx, ALB, Caddy, etc.) strips or overwrites untrusted client-supplied forwarding headers (`CF-Connecting-IP`, `X-Forwarded-For`, `X-Real-IP`) before requests reach the Payload application.
- Do not rely on `metadata.ip` for access control or rate-limiting decisions unless your proxy layer enforces trusted header sanitization.
