import { hasAllCapabilities, hasAnyCapability, hasCapability } from "../capabilities/checker";
import { hasAnyRole } from "../roles/checker";
import type { CapabilityCheckOptions, RoleCheckOptions, UserLike } from "../types";

/**
Additional options when checking capabilities via `requireCapability` or `requireFieldCapability`.
*/
export interface RequireCapabilityOptions<
  TRole extends string = string,
  TCapability extends string = string,
> extends CapabilityCheckOptions<TRole, TCapability> {
  /**
  When an array of capabilities is provided:
  - `'any'`: The user must satisfy at least one capability. (Default)
  - `'all'`: The user must satisfy all provided capabilities.
  @default 'any'
  */
  readonly mode?: "any" | "all";
}

/**
Evaluates whether a request user satisfies at least one of the required roles.
*/
export function hasRoleAccess<TRole extends string>(
  user: unknown,
  roles: readonly TRole[],
  options?: RoleCheckOptions,
): boolean {
  return Boolean(user) && hasAnyRole(user as UserLike, roles, options);
}

/**
Evaluates whether a request user satisfies the required capability or capability list.
*/
export function hasCapabilityAccess<TCapability extends string, TRole extends string>(
  user: unknown,
  capability: TCapability | readonly TCapability[],
  options?: RequireCapabilityOptions<TRole, TCapability>,
): boolean {
  if (!user) {
    return false;
  }

  if (Array.isArray(capability)) {
    const mode = options?.mode ?? "any";
    return mode === "all"
      ? hasAllCapabilities(user as UserLike, capability, options)
      : hasAnyCapability(user as UserLike, capability, options);
  }

  return hasCapability(user as UserLike, capability as TCapability, options);
}
