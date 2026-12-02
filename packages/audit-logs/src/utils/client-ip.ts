import { isIP } from "node:net";

import { stripControlChars } from "@payload-kit/internal-utils/sanitize";

import type { AuditClientIpResolver } from "../types";

/**
Maximum length of a valid textual IPv4 or IPv6 address (including IPv4-mapped IPv6).
*/
export const MAX_CLIENT_IP_LENGTH = 45;

/**
Options for {@link clientIpResolvers.forwardedFor}.
*/
export interface ForwardedForIpResolverOptions {
  /**
  Number of trusted reverse proxies appending to `x-forwarded-for` from right to left.

  - `1` (default): single reverse proxy in front of the app (e.g., AWS ALB, Nginx, Caddy, Traefik).
  - `2`: two trusted hops (e.g., CloudFront → AWS ALB → app).

  @defaultValue `1`
  */
  trustedHops?: number;
}

/**
Extracts a bare IP address candidate from common proxy formats such as:
- `192.0.2.1:54321` (IPv4 with port)
- `[2001:db8::1]:443` or `[2001:db8::1]` (bracketed IPv6 with or without port)
- `192.0.2.1` or `2001:db8::1` (bare IPv4 or IPv6)
*/
function unwrapIpCandidate(value: string): string {
  if (value.startsWith("[")) {
    const closingBracketIndex = value.indexOf("]");
    return closingBracketIndex > 1 ? value.slice(1, closingBracketIndex) : value;
  }

  // Strip `:port` from IPv4 addresses (single colon) while leaving IPv6 untouched.
  const firstColon = value.indexOf(":");
  return firstColon !== -1 && firstColon === value.lastIndexOf(":")
    ? value.slice(0, firstColon)
    : value;
}

/**
Sanitizes and validates a candidate client IP address.

Strips ASCII control characters, trims whitespace, unwraps optional brackets or port suffixes,
enforces the 45-character maximum IP length, and validates the result with `node:net`'s `isIP`.

@param rawIp - Candidate IP string from a proxy header or custom resolver.
@returns A validated IPv4/IPv6 address, or `undefined` if empty or invalid.
*/
export function normalizeClientIp(rawIp: unknown): string | undefined {
  if (typeof rawIp !== "string") {
    return undefined;
  }

  const cleaned = stripControlChars(rawIp).trim();
  if (cleaned.length === 0) {
    return undefined;
  }

  const candidate = unwrapIpCandidate(cleaned);
  if (candidate.length === 0 || candidate.length > MAX_CLIENT_IP_LENGTH) {
    return undefined;
  }

  return isIP(candidate) === 0 ? undefined : candidate;
}

/**
Resolves and validates the best-effort client IP address from standard reverse-proxy headers.

@remarks
Inspects the first address in `x-forwarded-for` and falls back to `x-real-ip` when present.
Provider-specific headers such as `cf-connecting-ip` are intentionally omitted by default;
configure `resolveClientIp` (or one of {@link clientIpResolvers}) in `auditPlugin` options
to read them explicitly.

@param headers - Standard Fetch `Headers` instance.
@returns A validated IPv4/IPv6 client IP address, or `undefined` when unavailable or invalid.
*/
export function getClientIp(headers?: Pick<Headers, "get">): string | undefined {
  if (!headers) {
    return undefined;
  }

  const forwardedFirst = headers.get("x-forwarded-for")?.split(",", 1)[0];
  const fromForwarded = normalizeClientIp(forwardedFirst);
  return fromForwarded ?? normalizeClientIp(headers.get("x-real-ip"));
}

function createHeaderIpResolver(headerNames: string | string[]): AuditClientIpResolver {
  const names = Array.isArray(headerNames) ? headerNames : [headerNames];

  return (req) => {
    const headers = req.headers;
    if (!headers) {
      return;
    }

    for (const name of names) {
      const value = headers.get(name);
      if (!value) {
        continue;
      }

      const normalized = normalizeClientIp(value.split(",", 1)[0]);
      if (normalized) {
        return normalized;
      }
    }

    return;
  };
}

function createForwardedForIpResolver(
  options: ForwardedForIpResolverOptions = {},
): AuditClientIpResolver {
  const trustedHops =
    typeof options.trustedHops === "number" &&
    Number.isSafeInteger(options.trustedHops) &&
    options.trustedHops >= 1
      ? options.trustedHops
      : 1;

  return (req) => {
    const rawHeader = req.headers?.get("x-forwarded-for");
    if (!rawHeader) {
      return;
    }

    const parts = rawHeader
      .split(",")
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0);

    if (parts.length === 0) {
      return;
    }

    const targetIndex = Math.max(0, parts.length - trustedHops);
    return normalizeClientIp(parts[targetIndex]);
  };
}

/**
Built-in client IP resolver presets for common reverse proxies and edge providers.

Pass any preset directly to `auditPlugin({ resolveClientIp })`.

@example
```ts
import { auditPlugin, clientIpResolvers } from "@payload-kit/audit-logs";

// Behind Cloudflare
auditPlugin({ resolveClientIp: clientIpResolvers.cloudflare });

// Behind AWS ALB / Nginx / Caddy (1 trusted hop appending to X-Forwarded-For)
auditPlugin({ resolveClientIp: clientIpResolvers.forwardedFor({ trustedHops: 1 }) });
```
*/
export const clientIpResolvers = {
  /**
  Resolves the client IP from Cloudflare's `cf-connecting-ip` header.
  */
  cloudflare: createHeaderIpResolver("cf-connecting-ip"),

  /**
  Resolves the client IP from Vercel's `x-vercel-forwarded-for` header.
  */
  vercel: createHeaderIpResolver("x-vercel-forwarded-for"),

  /**
  Resolves the client IP from Fly.io's `fly-client-ip` header.
  */
  fly: createHeaderIpResolver("fly-client-ip"),

  /**
  Resolves the client IP from Fastly's `fastly-client-ip` header.
  */
  fastly: createHeaderIpResolver("fastly-client-ip"),

  /**
  Resolves the client IP from `x-forwarded-for` by counting `trustedHops` proxies from right to left.
  Recommended for AWS ALB, CloudFront + ALB, Nginx, Caddy, and Traefik deployments that append
  the peer IP to `x-forwarded-for`.
  */
  forwardedFor: createForwardedForIpResolver,

  /**
  Resolves the client IP from one or more custom header names (first valid IP wins).
  */
  header: createHeaderIpResolver,
} as const;
