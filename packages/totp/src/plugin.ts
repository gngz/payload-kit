import type { Config, Plugin } from "payload";

import { extendUserCollection } from "./collection";
import {
  DEFAULT_AUTH_COLLECTION_SLUG,
  DEFAULT_BACKUP_CODE_COUNT,
  DEFAULT_ENDPOINT_PREFIX,
  DEFAULT_MAX_PENDING_ATTEMPTS,
  DEFAULT_PENDING_TOKEN_TTL_SECONDS,
  DEFAULT_SETUP_TOKEN_TTL_SECONDS,
  DEFAULT_TOTP_ALGORITHM,
  DEFAULT_TOTP_DIGITS,
  DEFAULT_TOTP_ISSUER,
  DEFAULT_TOTP_PERIOD,
  DEFAULT_TOTP_WINDOW,
} from "./constants";
import { createLoginHandler, createVerifyLoginHandler } from "./endpoints/login";
import { createDisableHandler, createRegenerateBackupCodesHandler } from "./endpoints/manage";
import { createSetupHandler, createVerifySetupHandler } from "./endpoints/setup";
import { createStatusHandler } from "./endpoints/status";
import type { ResolvedTotpPluginOptions, TotpPluginOptions } from "./types";

function normalizeEndpointPrefix(prefix: string | undefined): string {
  const raw = (prefix ?? DEFAULT_ENDPOINT_PREFIX).trim();
  if (!raw || raw === "/") {
    return DEFAULT_ENDPOINT_PREFIX;
  }
  const withLeadingSlash = raw.startsWith("/") ? raw : `/${raw}`;
  return withLeadingSlash.endsWith("/") ? withLeadingSlash.slice(0, -1) : withLeadingSlash;
}

/**
Resolves and validates user-provided {@link TotpPluginOptions} into internal defaults.

@param options - User plugin options.
@returns Validated resolved options.
*/
export function resolveTotpPluginOptions(
  options: TotpPluginOptions = {},
): ResolvedTotpPluginOptions {
  if (typeof options.encryptionSecret === "string" && !options.encryptionSecret.trim()) {
    throw new Error("TOTP encryptionSecret must be a non-empty string when provided.");
  }
  if (typeof options.tokenSigningSecret === "string" && !options.tokenSigningSecret.trim()) {
    throw new Error("TOTP tokenSigningSecret must be a non-empty string when provided.");
  }

  const period = options.period ?? DEFAULT_TOTP_PERIOD;
  if (!Number.isSafeInteger(period) || period <= 0) {
    throw new Error("TOTP period must be a positive integer.");
  }

  const window = options.window ?? DEFAULT_TOTP_WINDOW;
  if (!Number.isSafeInteger(window) || window < 0) {
    throw new Error("TOTP window must be a non-negative integer.");
  }

  const backupCodeCount = options.backupCodeCount ?? DEFAULT_BACKUP_CODE_COUNT;
  if (!Number.isSafeInteger(backupCodeCount) || backupCodeCount < 0) {
    throw new Error("TOTP backupCodeCount must be a non-negative integer.");
  }

  const pendingTokenTtlSeconds =
    options.pendingTokenTtlSeconds ?? DEFAULT_PENDING_TOKEN_TTL_SECONDS;
  if (!Number.isSafeInteger(pendingTokenTtlSeconds) || pendingTokenTtlSeconds <= 0) {
    throw new Error("TOTP pendingTokenTtlSeconds must be a positive integer.");
  }

  const setupTokenTtlSeconds = options.setupTokenTtlSeconds ?? DEFAULT_SETUP_TOKEN_TTL_SECONDS;
  if (!Number.isSafeInteger(setupTokenTtlSeconds) || setupTokenTtlSeconds <= 0) {
    throw new Error("TOTP setupTokenTtlSeconds must be a positive integer.");
  }

  const maxPendingAttempts = options.maxPendingAttempts ?? DEFAULT_MAX_PENDING_ATTEMPTS;
  if (!Number.isSafeInteger(maxPendingAttempts) || maxPendingAttempts <= 0) {
    throw new Error("TOTP maxPendingAttempts must be a positive integer.");
  }

  return {
    enabled: options.enabled ?? true,
    userCollectionSlug: options.userCollectionSlug || DEFAULT_AUTH_COLLECTION_SLUG,
    issuer: options.issuer?.trim() || DEFAULT_TOTP_ISSUER,
    period,
    digits: options.digits ?? DEFAULT_TOTP_DIGITS,
    algorithm: options.algorithm ?? DEFAULT_TOTP_ALGORITHM,
    window,
    backupCodeCount,
    enforce: options.enforce ?? false,
    encryptionSecret: options.encryptionSecret?.trim(),
    tokenSigningSecret: options.tokenSigningSecret?.trim(),
    pendingTokenTtlSeconds,
    setupTokenTtlSeconds,
    maxPendingAttempts,
    endpointPrefix: normalizeEndpointPrefix(options.endpointPrefix),
  };
}

/**
RFC 6238 TOTP Two-Factor Authentication (2FA/MFA) plugin for Payload CMS.

Provides:
- Zero-dependency RFC 6238 TOTP & RFC 4226 HOTP generation/verification using `node:crypto`.
- AES-256-GCM encryption at rest for user TOTP secrets with domain-separated HKDF-SHA512 keys.
- Anti-replay protection (`totpLastUsedCounter`) and single-use HMAC-hashed backup codes.
- Two-step login challenge via short-lived, signed `HttpOnly` cookies with attempt limiting.
- Full compatibility with `@payload-kit/oidc`, `@payload-kit/password-policy`, and `@payload-kit/audit-logs`.

@param options - Plugin configuration options.
@returns Configured Payload plugin function.
*/
export function totpPlugin(options: TotpPluginOptions = {}): Plugin {
  return (incomingConfig: Config): Config => {
    if (options.enabled === false) {
      return incomingConfig;
    }

    const resolved = resolveTotpPluginOptions(options);
    const prefix = resolved.endpointPrefix;

    const collections = (incomingConfig.collections || []).map((collection) =>
      collection.slug === resolved.userCollectionSlug
        ? extendUserCollection(collection)
        : collection,
    );

    const endpoints = [
      ...(incomingConfig.endpoints || []),
      {
        path: `${prefix}/status`,
        method: "get" as const,
        handler: createStatusHandler(resolved),
      },
      {
        path: `${prefix}/setup`,
        method: "post" as const,
        handler: createSetupHandler(resolved),
      },
      {
        path: `${prefix}/verify-setup`,
        method: "post" as const,
        handler: createVerifySetupHandler(resolved),
      },
      {
        path: `${prefix}/login`,
        method: "post" as const,
        handler: createLoginHandler(resolved),
      },
      {
        path: `${prefix}/verify`,
        method: "post" as const,
        handler: createVerifyLoginHandler(resolved),
      },
      {
        path: `${prefix}/disable`,
        method: "post" as const,
        handler: createDisableHandler(resolved),
      },
      {
        path: `${prefix}/backup-codes`,
        method: "post" as const,
        handler: createRegenerateBackupCodesHandler(resolved),
      },
    ];

    return {
      ...incomingConfig,
      collections,
      endpoints,
    };
  };
}
