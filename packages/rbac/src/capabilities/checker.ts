import { getRbacConfig } from "../registry";
import { hasRole } from "../roles/checker";
import type { CapabilityCheckOptions, UserLike } from "../types";
import { doesMatchCapability } from "./matcher";
import { resolveUserCapabilities } from "./resolver";

/**
Checks whether a user possesses the required capability, either directly, through assigned roles,
role inheritance, wildcard patterns, anonymous/public role, or super-admin privilege.

@param user - The user to evaluate, or null/undefined for anonymous visitors.
@param capability - The specific capability string required (e.g., `'site:read'`).
@param options - Custom options to override roles configuration or super-admin role.
@returns True if the user has the capability, false otherwise.

@example
```typescript
if (hasCapability(user, 'orders:delete')) {
  // Proceed with order deletion
}
```
*/
export function hasCapability<TRole extends string = string, TCapability extends string = string>(
  user: UserLike | null | undefined,
  capability: TCapability,
  options?: CapabilityCheckOptions<TRole, TCapability>,
): boolean {
  const globalConfig = getRbacConfig<TRole, TCapability>();
  const superAdminRole =
    options?.superAdminRole === undefined
      ? (globalConfig?.superAdminRole ?? ("admin" as TRole))
      : options.superAdminRole;

  // Super-admin bypass grants all capabilities unconditionally to authenticated admins
  if (user && superAdminRole && hasRole(user, superAdminRole, options)) {
    return true;
  }

  const userCapabilities = resolveUserCapabilities(user, options);
  for (const grantedPattern of userCapabilities) {
    if (doesMatchCapability(grantedPattern, capability)) {
      return true;
    }
  }

  return false;
}

/**
Checks whether a user possesses at least one capability from a list of capabilities.

@param user - The user to evaluate, or null/undefined for anonymous visitors.
@param capabilities - An array of capabilities to check against.
@param options - Custom options to override roles configuration or super-admin role.
@returns True if the user satisfies at least one capability, false otherwise.

@example
```typescript
if (hasAnyCapability(user, ['orders:read', 'orders:read_all'])) {
  // Authorized to view orders
}
```
*/
export function hasAnyCapability<
  TRole extends string = string,
  TCapability extends string = string,
>(
  user: UserLike | null | undefined,
  capabilities: readonly TCapability[],
  options?: CapabilityCheckOptions<TRole, TCapability>,
): boolean {
  return capabilities.some((cap) => hasCapability(user, cap, options));
}

/**
Checks whether a user possesses all capabilities from a list of capabilities.

@param user - The user to evaluate, or null/undefined for anonymous visitors.
@param capabilities - An array of required capabilities that must all be satisfied.
@param options - Custom options to override roles configuration or super-admin role.
@returns True if the user satisfies every capability in the list, false otherwise.

@example
```typescript
if (hasAllCapabilities(user, ['orders:export', 'reports:generate'])) {
  // Authorized for batch export and report generation
}
```
*/
export function hasAllCapabilities<
  TRole extends string = string,
  TCapability extends string = string,
>(
  user: UserLike | null | undefined,
  capabilities: readonly TCapability[],
  options?: CapabilityCheckOptions<TRole, TCapability>,
): boolean {
  return capabilities.length > 0 && capabilities.every((cap) => hasCapability(user, cap, options));
}
