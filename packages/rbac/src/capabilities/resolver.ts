import { getRbacConfig } from "../registry";
import { isUserFromAllowedCollection, resolveUserRoles } from "../roles/checker";
import type { CapabilityCheckOptions, RolesConfig, UserLike } from "../types";

/**
Recursively resolves all granted capabilities for a specified role, including
capabilities inherited from ancestor roles. Employs cycle-detection to prevent infinite recursion.

@param role - The role identifier to resolve.
@param rolesConfig - The dictionary of defined roles and their capabilities.
@param visitedRoles - Internal set tracking visited roles during recursion to avoid cycles.
@returns A Set containing all unique capability patterns granted to this role.

@example
```typescript
const caps = resolveRoleCapabilities('manager', rolesConfig);
```
*/
export function resolveRoleCapabilities<
  TRole extends string = string,
  TCapability extends string = string,
>(
  role: TRole,
  rolesConfig: RolesConfig<TRole, TCapability>,
  visitedRoles: Set<string> = new Set<string>(),
): Set<string> {
  const result = new Set<string>();

  if (visitedRoles.has(role)) {
    return result;
  }
  visitedRoles.add(role);

  if (!Object.hasOwn(rolesConfig, role)) {
    return result;
  }

  const definition = rolesConfig[role];
  if (!definition) {
    return result;
  }

  // Add direct capabilities
  for (const capability of definition.capabilities) {
    result.add(capability);
  }

  // Traverse inherited roles
  if (definition.inherits && Array.isArray(definition.inherits)) {
    for (const parentRole of definition.inherits) {
      const parentCapabilities = resolveRoleCapabilities(parentRole, rolesConfig, visitedRoles);
      for (const cap of parentCapabilities) {
        result.add(cap);
      }
    }
  }

  return result;
}

/**
Aggregates all granted capabilities for a user, combining capabilities from
all their assigned roles and any direct capabilities explicitly assigned to the user object.

@param user - The user whose capabilities should be resolved.
@param options - Configuration options containing role definitions and field mapping.
@returns A Set of all capabilities granted to the user.

@example
```typescript
const caps = resolveUserCapabilities(user, { roles: rolesConfig });
```
*/
export function resolveUserCapabilities<
  TRole extends string = string,
  TCapability extends string = string,
>(
  user: UserLike | null | undefined,
  options?: CapabilityCheckOptions<TRole, TCapability>,
): Set<string> {
  const result = new Set<string>();

  const globalConfig = getRbacConfig<TRole, TCapability>();
  const rolesConfig = options?.roles ?? globalConfig?.roles;

  if (!user || typeof user !== "object") {
    const anonymousRole =
      options?.anonymousRole === undefined ? globalConfig?.anonymousRole : options.anonymousRole;

    return anonymousRole && rolesConfig && Object.hasOwn(rolesConfig, anonymousRole)
      ? resolveRoleCapabilities(anonymousRole, rolesConfig)
      : result;
  }

  if (!isUserFromAllowedCollection(user, options?.userCollectionSlug)) {
    return result;
  }

  // Resolve capabilities from assigned roles
  if (rolesConfig) {
    const userRoles = resolveUserRoles(user, {
      rolesFieldName: options?.rolesFieldName,
      anonymousRole: options?.anonymousRole,
      userCollectionSlug: options?.userCollectionSlug,
    });
    for (const role of userRoles) {
      const roleCapabilities = resolveRoleCapabilities(role as TRole, rolesConfig);
      for (const cap of roleCapabilities) {
        result.add(cap);
      }
    }
  }

  // Include direct user capabilities only when explicitly opted in
  const allowDirectCapabilities =
    options?.allowDirectUserCapabilities ?? globalConfig?.allowDirectUserCapabilities ?? false;
  if (allowDirectCapabilities && Array.isArray(user.capabilities)) {
    for (const cap of user.capabilities) {
      if (typeof cap === "string" && cap.trim().length > 0) {
        result.add(cap.trim());
      }
    }
  }

  return result;
}
