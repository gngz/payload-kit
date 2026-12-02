import type { Payload } from "payload";

import { SSO_SETTINGS_GLOBAL_SLUG } from "../constants";
import type {
  OidcRoleMappingConfig,
  SanitizedOidcPluginOptions,
  SsoSettingsDocument,
} from "../types";

/**
Resolved SSO settings combining static plugin options and dynamic CMS Global overrides.
*/
export interface ResolvedSsoRuntimeSettings {
  /**
  Whether SSO authentication is enabled at runtime.
  */
  ssoEnabled: boolean;
  /**
  Whether first-time SSO users should be automatically created.
  */
  autoCreateUser: boolean;
  /**
  Localized login button label override from CMS Global, if configured.
  */
  buttonLabel?: Record<string, string>;
  /**
  Effective role mapping configuration merged with CMS Global group mappings.
  */
  roleMapping?: OidcRoleMappingConfig;
}

async function loadSsoSettingsGlobal(
  payload: Payload,
  isAdminSettingsGlobalEnabled: boolean | undefined,
  shouldThrowOnError: boolean,
): Promise<SsoSettingsDocument | undefined> {
  if (!isAdminSettingsGlobalEnabled || typeof payload.findGlobal !== "function") {
    return undefined;
  }

  try {
    const document = (await payload.findGlobal({
      slug: SSO_SETTINGS_GLOBAL_SLUG as never,
      depth: 0,
    })) as SsoSettingsDocument | undefined;

    return document ?? undefined;
  } catch (error) {
    payload.logger?.warn?.({
      msg: "Failed to load sso-settings global",
      err: error instanceof Error ? error.message : String(error),
    });
    if (shouldThrowOnError) {
      throw error;
    }
    return undefined;
  }
}

/**
Safely reads the optional `sso-settings` Global from Payload if enabled in plugin options.

@param payload - Active Payload instance.
@param isAdminSettingsGlobalEnabled - Whether the global is registered.
@returns The settings global document, or undefined if disabled/unavailable.
*/
export async function readSsoSettingsGlobal(
  payload: Payload,
  isAdminSettingsGlobalEnabled?: boolean,
): Promise<SsoSettingsDocument | undefined> {
  return loadSsoSettingsGlobal(payload, isAdminSettingsGlobalEnabled, false);
}

/**
Resolves effective runtime SSO configuration by merging static plugin options
with dynamic overrides from the `sso-settings` Global when enabled.

Fails closed (`ssoEnabled: false`) when `enableAdminSettingsGlobal` is active and
reading the runtime global fails, so a database error can never bypass a runtime
SSO kill-switch.

@param payload - Active Payload instance.
@param options - Sanitized static plugin options.
@returns Merged runtime settings.
*/
export async function resolveSsoRuntimeSettings(
  payload: Payload,
  options: SanitizedOidcPluginOptions,
): Promise<ResolvedSsoRuntimeSettings> {
  let globalDocument: SsoSettingsDocument | undefined;
  try {
    globalDocument = await loadSsoSettingsGlobal(payload, options.enableAdminSettingsGlobal, true);
  } catch {
    return {
      ssoEnabled: false,
      autoCreateUser: false,
      roleMapping: options.roleMapping,
    };
  }

  const isSsoEnabled = options.enabled !== false && globalDocument?.enabled !== false;

  const isAutoCreateUser =
    typeof globalDocument?.autoCreateUser === "boolean"
      ? globalDocument.autoCreateUser
      : (options.autoCreateUser ?? false);

  const buttonLabel: Record<string, string> = {};
  if (globalDocument?.buttonLabelPt?.trim()) {
    buttonLabel.pt = globalDocument.buttonLabelPt.trim();
  }
  if (globalDocument?.buttonLabelEn?.trim()) {
    buttonLabel.en = globalDocument.buttonLabelEn.trim();
  }

  const mergedMap: Record<string, string> = Object.create(null) as Record<string, string>;
  if (options.roleMapping?.map) {
    for (const [group, role] of Object.entries(options.roleMapping.map)) {
      mergedMap[group] = role;
    }
  }
  if (Array.isArray(globalDocument?.groupMappings)) {
    for (const entry of globalDocument.groupMappings) {
      const group = entry.oidcGroup?.trim();
      const role = entry.mappedRole?.trim();
      if (group && role) {
        mergedMap[group] = role;
      }
    }
  }

  const roleMapping: OidcRoleMappingConfig | undefined =
    options.roleMapping || Object.keys(mergedMap).length > 0
      ? {
          ...options.roleMapping,
          map: mergedMap,
        }
      : undefined;

  return {
    ssoEnabled: isSsoEnabled,
    autoCreateUser: isAutoCreateUser,
    buttonLabel: Object.keys(buttonLabel).length > 0 ? buttonLabel : undefined,
    roleMapping,
  };
}
