import type {
  Access,
  AccessArgs,
  CollectionConfig,
  Config,
  CustomComponent,
  GlobalConfig,
  PayloadRequest,
  Plugin,
} from "payload";

import { extendUserCollection } from "./collection";
import {
  DEFAULT_AUTH_COLLECTION_SLUG,
  DEFAULT_BACKUP_CODE_COUNT,
  DEFAULT_SETUP_ROUTE,
  DEFAULT_TOTP_ISSUER,
  DEFAULT_VERIFY_ROUTE,
  TOTP_ENDPOINT_PREFIX,
  TOTP_GUARD_COMPONENT,
  TOTP_SETUP_VIEW,
  TOTP_VERIFY_VIEW,
} from "./constants";
import {
  createTotpEndpoints,
  findUserById,
  hasValidTotpCookie,
  isRequestTotpVerified,
  isTotpRequiredForUser,
} from "./endpoints";
import type { ResolvedTotpPluginOptions, TotpPluginOptions } from "./types";

const TOTP_PENDING_CONTEXT_KEY = "__payloadKitTotpPending";

const activeTotpState: { options?: ResolvedTotpPluginOptions } = {};

/**
Returns the most recently resolved TOTP plugin options for Admin Server Components.
*/
export function getActiveTotpOptions(): ResolvedTotpPluginOptions | undefined {
  return activeTotpState.options;
}

function getComponentPath(entry: CustomComponent): string | undefined {
  if (!entry) return undefined;
  return typeof entry === "string" ? entry : entry.path;
}

async function isTotpPendingForRequest(
  request: PayloadRequest,
  options: ResolvedTotpPluginOptions,
): Promise<boolean> {
  const requestUser = request.user as
    { id?: string | number; collection?: string } | null | undefined;

  if (
    !requestUser?.id ||
    (requestUser.collection && requestUser.collection !== options.userCollectionSlug)
  ) {
    return false;
  }

  // Fast path: valid signed cookie avoids any DB lookup on verified requests.
  if (hasValidTotpCookie(request, requestUser.id, options.userCollectionSlug)) {
    return false;
  }

  const context = request.context as Record<string, unknown> | undefined;
  if (context && typeof context[TOTP_PENDING_CONTEXT_KEY] === "boolean") {
    return context[TOTP_PENDING_CONTEXT_KEY];
  }

  const user = await findUserById(request, options.userCollectionSlug, requestUser.id);
  const isPending = Boolean(
    user &&
    (user.totpEnabled === true || isTotpRequiredForUser(options, user, request)) &&
    !isRequestTotpVerified(request, user, options),
  );

  if (context) {
    context[TOTP_PENDING_CONTEXT_KEY] = isPending;
  }
  return isPending;
}

function wrapAccess(
  existingAccess: Access | undefined,
  options: ResolvedTotpPluginOptions,
  isSelfReadOnly = false,
): Access {
  return async (accessArguments: AccessArgs) => {
    const request = accessArguments.req;
    const isPending = await isTotpPendingForRequest(request, options);
    if (isPending) {
      const userId = (request.user as { id?: string | number } | null | undefined)?.id;
      return isSelfReadOnly && userId !== undefined ? { id: { equals: userId } } : false;
    }

    return existingAccess ? existingAccess(accessArguments) : Boolean(request.user);
  };
}

function protectCollectionAccess(
  collection: CollectionConfig,
  options: ResolvedTotpPluginOptions,
): CollectionConfig {
  const isAuthCollection = collection.slug === options.userCollectionSlug;
  const existing = collection.access ?? {};
  return {
    ...collection,
    access: {
      ...existing,
      // On the auth collection, restrict pending TOTP sessions to reading only their own doc (`/api/users/me`).
      read: wrapAccess(existing.read, options, isAuthCollection),
      create: wrapAccess(existing.create, options),
      update: wrapAccess(existing.update, options),
      delete: wrapAccess(existing.delete, options),
    },
  };
}

function protectGlobalAccess(
  globalConfig: GlobalConfig,
  options: ResolvedTotpPluginOptions,
): GlobalConfig {
  const existing = globalConfig.access ?? {};
  return {
    ...globalConfig,
    access: {
      ...existing,
      read: wrapAccess(existing.read, options),
      update: wrapAccess(existing.update, options),
    },
  };
}

/**
Resolves and validates {@link TotpPluginOptions} with defaults.
*/
export function resolveTotpPluginOptions(
  options: TotpPluginOptions = {},
): ResolvedTotpPluginOptions {
  const backupCodeCount = options.backupCodeCount ?? DEFAULT_BACKUP_CODE_COUNT;
  if (!Number.isSafeInteger(backupCodeCount) || backupCodeCount < 0) {
    throw new Error("TOTP backupCodeCount must be a non-negative integer.");
  }

  return {
    enabled: options.enabled ?? true,
    userCollectionSlug: options.userCollectionSlug || DEFAULT_AUTH_COLLECTION_SLUG,
    issuer: options.issuer?.trim() || DEFAULT_TOTP_ISSUER,
    backupCodeCount,
    enforce: options.enforce ?? false,
    skipForOidc: options.skipForOidc ?? true,
    adminUi: options.adminUi ?? true,
  };
}

/**
RFC 6238 TOTP Two-Factor Authentication plugin for Payload CMS.
Works natively with Payload's built-in `/admin/login`.
*/
export function totpPlugin(options: TotpPluginOptions = {}): Plugin {
  return (incomingConfig: Config): Config => {
    if (options.enabled === false) return incomingConfig;

    const resolved = resolveTotpPluginOptions(options);
    activeTotpState.options = resolved;
    const handlers = createTotpEndpoints(resolved);

    const collections = (incomingConfig.collections || []).map((collection) => {
      const updated =
        collection.slug === resolved.userCollectionSlug
          ? extendUserCollection(collection, { includeAccountUi: resolved.adminUi })
          : collection;
      return protectCollectionAccess(updated, resolved);
    });

    const globals = (incomingConfig.globals || []).map((globalConfig) =>
      protectGlobalAccess(globalConfig, resolved),
    );

    const endpoints = [
      ...(incomingConfig.endpoints || []),
      { path: `${TOTP_ENDPOINT_PREFIX}/status`, method: "get" as const, handler: handlers.status },
      { path: `${TOTP_ENDPOINT_PREFIX}/setup`, method: "post" as const, handler: handlers.setup },
      {
        path: `${TOTP_ENDPOINT_PREFIX}/verify-setup`,
        method: "post" as const,
        handler: handlers.verifySetup,
      },
      {
        path: `${TOTP_ENDPOINT_PREFIX}/verify`,
        method: "post" as const,
        handler: handlers.verify,
      },
      {
        path: `${TOTP_ENDPOINT_PREFIX}/disable`,
        method: "post" as const,
        handler: handlers.disable,
      },
      {
        path: `${TOTP_ENDPOINT_PREFIX}/backup-codes`,
        method: "post" as const,
        handler: handlers.backupCodes,
      },
    ];

    let adminConfig = incomingConfig.admin;
    if (resolved.adminUi) {
      const existingComponents = incomingConfig.admin?.components ?? {};
      const existingBeforeNav = existingComponents.beforeNavLinks ?? [];
      const hasGuard = existingBeforeNav.some(
        (item) => getComponentPath(item) === TOTP_GUARD_COMPONENT,
      );

      const guardEntry: CustomComponent = {
        path: TOTP_GUARD_COMPONENT,
        serverProps: {
          userCollectionSlug: resolved.userCollectionSlug,
          skipForOidc: resolved.skipForOidc,
          ...(typeof resolved.enforce === "boolean" && { enforce: resolved.enforce }),
        },
      };

      adminConfig = {
        ...incomingConfig.admin,
        components: {
          ...existingComponents,
          beforeNavLinks: hasGuard ? existingBeforeNav : [...existingBeforeNav, guardEntry],
          views: {
            ...existingComponents.views,
            totpVerify: { Component: TOTP_VERIFY_VIEW, path: DEFAULT_VERIFY_ROUTE, exact: true },
            totpSetup: { Component: TOTP_SETUP_VIEW, path: DEFAULT_SETUP_ROUTE, exact: true },
          },
        },
      };
    }

    return { ...incomingConfig, admin: adminConfig, collections, globals, endpoints };
  };
}
