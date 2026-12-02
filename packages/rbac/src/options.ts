import { getRbacConfig } from "./registry";
import type { CapabilityCheckOptions, RoleCheckOptions, RolesConfig } from "./types";

/**
Resolves an optional tri-state override against a global registry default:
- `undefined` inherits the global registry value,
- `null` explicitly disables / ignores the global registry value,
- any other value is used as-is.
*/
function resolveTriState<T>(
  override: T | null | undefined,
  globalValue: T | null = null,
): T | null {
  return override === undefined ? globalValue : override;
}

export function resolveEffectiveUserCollectionSlug(
  userCollectionSlug?: string | null,
): string | null {
  return resolveTriState(userCollectionSlug, getRbacConfig()?.userCollectionSlug);
}

export interface EffectiveRoleOptions {
  readonly rolesFieldName: string | null;
  readonly anonymousRole: string | null;
  readonly userCollectionSlug: string | null;
}

export function resolveEffectiveRoleOptions(options?: RoleCheckOptions): EffectiveRoleOptions {
  const globalConfig = getRbacConfig();
  return {
    rolesFieldName: resolveTriState(options?.rolesFieldName, globalConfig?.rolesFieldName),
    anonymousRole: resolveTriState(options?.anonymousRole, globalConfig?.anonymousRole),
    userCollectionSlug: resolveTriState(
      options?.userCollectionSlug,
      globalConfig?.userCollectionSlug,
    ),
  };
}

export interface EffectiveCapabilityOptions<
  TRole extends string = string,
  TCapability extends string = string,
> extends EffectiveRoleOptions {
  readonly roles: RolesConfig<TRole, TCapability> | undefined;
  readonly superAdminRole: TRole | null;
  readonly allowDirectUserCapabilities: boolean;
}

export function resolveEffectiveCapabilityOptions<
  TRole extends string = string,
  TCapability extends string = string,
>(
  options?: CapabilityCheckOptions<TRole, TCapability>,
): EffectiveCapabilityOptions<TRole, TCapability> {
  const globalConfig = getRbacConfig<TRole, TCapability>();
  return {
    roles: options?.roles ?? globalConfig?.roles,
    superAdminRole: resolveTriState(options?.superAdminRole, globalConfig?.superAdminRole),
    anonymousRole: resolveTriState(options?.anonymousRole, globalConfig?.anonymousRole),
    rolesFieldName: resolveTriState(options?.rolesFieldName, globalConfig?.rolesFieldName),
    userCollectionSlug: resolveTriState(
      options?.userCollectionSlug,
      globalConfig?.userCollectionSlug,
    ),
    allowDirectUserCapabilities:
      options?.allowDirectUserCapabilities ?? globalConfig?.allowDirectUserCapabilities ?? false,
  };
}
