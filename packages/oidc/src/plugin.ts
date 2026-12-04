import type { Config, CustomComponent, Plugin } from "payload";

import { extendUserCollection } from "./collection";
import {
  DEFAULT_AUTH_COLLECTION_SLUG,
  ENDPOINT_AUTHORIZE_PATH,
  ENDPOINT_CALLBACK_PATH,
  OIDC_LOGIN_BUTTON,
} from "./constants";
import { createAuthorizeHandler } from "./endpoints/authorize";
import { createCallbackHandler } from "./endpoints/callback";
import { createSsoSettingsGlobal } from "./globals/sso-settings";
import { resolveStateSigningSecret } from "./lib/crypto";
import { getOidcDiscovery } from "./lib/discovery";
import { resolveAllowedAlgorithms } from "./lib/id-token-verifier";
import type { OidcPluginOptions, SanitizedOidcPluginOptions } from "./types";

function buildLoginComponentEntry(options: OidcPluginOptions<unknown>): CustomComponent {
  const buttonPath = options.ui?.CustomButton || OIDC_LOGIN_BUTTON;
  const clientProperties: Record<string, unknown> = {};

  if (options.ui?.buttonLabel !== undefined) {
    clientProperties.buttonLabel = options.ui.buttonLabel;
  }
  if (options.ui?.showDivider !== undefined) {
    clientProperties.showDivider = options.ui.showDivider;
  }
  if (options.ui?.dividerText !== undefined) {
    clientProperties.dividerText = options.ui.dividerText;
  }
  if (options.ui?.providerIcon !== undefined) {
    clientProperties.providerIcon = options.ui.providerIcon;
  }
  if (options.ui?.buttonStyle !== undefined) {
    clientProperties.buttonStyle = options.ui.buttonStyle;
  }
  if (options.ui?.buttonSize !== undefined) {
    clientProperties.buttonSize = options.ui.buttonSize;
  }
  if (options.ui?.authorizeUrl !== undefined) {
    clientProperties.authorizeUrl = options.ui.authorizeUrl;
  }
  if (options.ui?.className !== undefined) {
    clientProperties.className = options.ui.className;
  }
  if (options.ui?.style !== undefined) {
    clientProperties.style = options.ui.style;
  }

  return Object.keys(clientProperties).length > 0
    ? { path: buttonPath, clientProps: clientProperties }
    : buttonPath;
}

function getComponentPath(entry: CustomComponent): string | undefined {
  if (!entry) {
    return undefined;
  }
  return typeof entry === "string" ? entry : entry.path;
}

async function prewarmDiscovery(issuer: string): Promise<void> {
  try {
    await getOidcDiscovery(issuer);
  } catch {
    // Pre-warming discovery document in background; non-fatal
  }
}

/**
Universal OpenID Connect (OIDC) & SSO Plugin for Payload CMS.

Provides:
- OIDC Discovery and authorization code flow with RFC 7636 PKCE and `nonce` verification.
- Cryptographic `id_token` verification against provider JWKS via `jose`.
- Local fallback authentication preservation (zero interference with password/TOTP).
- Universal role resolver compatible with any RBAC architecture.
- Optional runtime `sso-settings` CMS Global and non-destructive UI injection.

@param options - Plugin configuration options.
@returns Configured Payload plugin function.
*/
export function oidcPlugin<TRole = string>(options: OidcPluginOptions<TRole>): Plugin {
  return (incomingConfig: Config): Config => {
    // If explicitly disabled or not configured, return config untouched
    const isConfigured = Boolean(options.issuer?.trim() && options.clientId?.trim());
    if (!isConfigured || options.enabled === false) {
      return incomingConfig;
    }

    if (options.allowedAlgorithms) {
      resolveAllowedAlgorithms(options.allowedAlgorithms);
    }

    if (options.stateSigningSecret !== undefined) {
      resolveStateSigningSecret(options.stateSigningSecret);
    }

    const config: Config = { ...incomingConfig };
    const userCollectionSlug = options.userCollectionSlug || DEFAULT_AUTH_COLLECTION_SLUG;

    // 1. Register SSO endpoints
    const sanitizedOptions = options as SanitizedOidcPluginOptions;
    const authorizeHandler = createAuthorizeHandler(sanitizedOptions);
    const callbackHandler = createCallbackHandler(sanitizedOptions);

    config.endpoints = [
      ...(config.endpoints || []),
      {
        path: ENDPOINT_AUTHORIZE_PATH,
        method: "get",
        handler: authorizeHandler,
      },
      {
        path: ENDPOINT_CALLBACK_PATH,
        method: "get",
        handler: callbackHandler,
      },
    ];

    // 2. Extend user collection with OIDC audit fields
    config.collections = (config.collections || []).map((collection) => {
      return collection.slug === userCollectionSlug ? extendUserCollection(collection) : collection;
    });

    // 3. Register optional CMS Settings Global
    if (options.enableAdminSettingsGlobal) {
      config.globals = [
        ...(config.globals || []),
        createSsoSettingsGlobal({
          adminGroupName: options.adminGroup,
          rolesField: options.roleMapping?.userField,
          userCollectionSlug,
          isAutoCreateUserDefault: options.autoCreateUser ?? false,
          settingsAccess: options.settingsAccess,
        }),
      ];
    }

    // 4. Safe UI injection (non-destructive, avoids duplicate path registration)
    const injection = options.ui?.injection ?? "manual";
    if (injection === "beforeLogin" || injection === "afterLogin") {
      const adminConfig = { ...config.admin };
      const components = { ...adminConfig.components };
      const componentEntry = buildLoginComponentEntry(options as OidcPluginOptions<unknown>);
      const targetPath = getComponentPath(componentEntry);

      const existingList =
        injection === "beforeLogin" ? components.beforeLogin || [] : components.afterLogin || [];
      const isAlreadyPresent = existingList.some((item) => getComponentPath(item) === targetPath);

      if (!isAlreadyPresent) {
        if (injection === "beforeLogin") {
          components.beforeLogin = [...existingList, componentEntry];
        } else {
          components.afterLogin = [...existingList, componentEntry];
        }
      }

      adminConfig.components = components;
      config.admin = adminConfig;
    }

    // 5. Pre-warm OIDC discovery cache on startup
    const existingOnInit = config.onInit;
    config.onInit = async (payload) => {
      if (existingOnInit) {
        await existingOnInit(payload);
      }
      if (options.issuer) {
        void prewarmDiscovery(options.issuer);
      }
    };

    return config;
  };
}
