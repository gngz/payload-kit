import { getRbacConfig } from "../registry";
import type { RoleCheckOptions, UserLike } from "../types";

/**
Validates whether an authenticated user belongs to the expected Payload auth collection.
When no `userCollectionSlug` is configured (`undefined` or `null`), any user object is accepted.
When configured, fails closed unless `user.collection` matches the expected slug.
*/
export function isUserFromAllowedCollection(
  user: UserLike | null | undefined,
  userCollectionSlug?: string | null,
): boolean {
  if (!user || typeof user !== "object") {
    return false;
  }

  const expectedCollection =
    userCollectionSlug === undefined ? getRbacConfig()?.userCollectionSlug : userCollectionSlug;

  if (!expectedCollection) {
    return true;
  }

  const actualCollection = Object.hasOwn(user, "collection") ? user.collection : undefined;
  return typeof actualCollection === "string" && actualCollection === expectedCollection;
}

/**
Extracts and normalizes the assigned roles of a user into an array of string identifiers.

@param user - The user object to inspect, or null/undefined.
@param rolesFieldName - Name of the field containing the role(s). Defaults to plugin config or `'role'`.
@returns An array of trimmed, non-empty role identifiers.

@example
```typescript
resolveUserRoles({ role: 'admin' }); // ['admin']
resolveUserRoles({ roles: ['editor', 'operator'] }); // ['editor', 'operator']
resolveUserRoles(null); // []
```
*/
export function resolveUserRoles(
  user?: UserLike | null,
  optionsOrFieldName?: RoleCheckOptions | string,
): readonly string[] {
  const options = typeof optionsOrFieldName === "object" ? optionsOrFieldName : undefined;
  if (!user || typeof user !== "object") {
    const anonymousRole =
      options?.anonymousRole === undefined ? getRbacConfig()?.anonymousRole : options.anonymousRole;

    return anonymousRole ? [anonymousRole] : [];
  }

  if (!isUserFromAllowedCollection(user, options?.userCollectionSlug)) {
    return [];
  }

  const explicitFieldName =
    typeof optionsOrFieldName === "string"
      ? optionsOrFieldName
      : options?.rolesFieldName === undefined
        ? getRbacConfig()?.rolesFieldName
        : options.rolesFieldName;
  const fieldName = explicitFieldName ?? "role";

  // Always inspect the configured fieldName first to prevent shadowing by unrelated properties
  const configuredValue = Object.hasOwn(user, fieldName) ? user[fieldName] : undefined;
  if (Array.isArray(configuredValue)) {
    return configuredValue
      .filter((role): role is string => typeof role === "string" && role.trim().length > 0)
      .map((role) => role.trim());
  }

  if (typeof configuredValue === "string" && configuredValue.trim().length > 0) {
    return [configuredValue.trim()];
  }

  // When a custom rolesFieldName was explicitly configured, never fall back to unrelated
  // `user.roles` / `user.role` fields (prevents privilege escalation when roles are cleared).
  if (typeof explicitFieldName === "string") {
    return [];
  }

  // Fallback to default Payload conventions when no custom rolesFieldName was configured
  const fallbackRoles = Object.hasOwn(user, "roles") ? user.roles : undefined;
  if (Array.isArray(fallbackRoles)) {
    return fallbackRoles
      .filter((role): role is string => typeof role === "string" && role.trim().length > 0)
      .map((role) => role.trim());
  }

  const fallbackRole = Object.hasOwn(user, "role") ? user.role : undefined;
  return typeof fallbackRole === "string" && fallbackRole.trim().length > 0
    ? [fallbackRole.trim()]
    : [];
}

/**
Verifies whether a user has been assigned a specific role.

@param user - The user to evaluate.
@param role - The expected role identifier.
@param options - Optional overrides for role extraction.
@returns True if the user has the specified role, false otherwise.

@example
```typescript
if (hasRole(user, 'admin')) {
  // Authorized for administrator role
}
```
*/
export function hasRole<TRole extends string = string>(
  user: UserLike | null | undefined,
  role: TRole,
  options?: RoleCheckOptions,
): boolean {
  const userRoles = resolveUserRoles(user, options);
  return userRoles.includes(role);
}

/**
Verifies whether a user has at least one of the specified roles.

@param user - The user to evaluate.
@param roles - The list of acceptable roles.
@param options - Optional overrides for role extraction.
@returns True if the user has at least one matching role, false otherwise.

@example
```typescript
if (hasAnyRole(user, ['admin', 'manager'])) {
  // Authorized for either admin or manager
}
```
*/
export function hasAnyRole<TRole extends string = string>(
  user: UserLike | null | undefined,
  roles: readonly TRole[],
  options?: RoleCheckOptions,
): boolean {
  if (roles.length === 0) {
    return false;
  }
  const userRoles = resolveUserRoles(user, options);
  const userRolesSet = new Set(userRoles);
  return roles.some((role) => userRolesSet.has(role));
}

/**
Verifies whether a user has all of the specified roles.

@param user - The user to evaluate.
@param roles - The list of required roles.
@param options - Optional overrides for role extraction.
@returns True if the user possesses every required role, false otherwise.

@example
```typescript
if (hasAllRoles(user, ['verified', 'subscriber'])) {
  // Authorized only if both roles are present
}
```
*/
export function hasAllRoles<TRole extends string = string>(
  user: UserLike | null | undefined,
  roles: readonly TRole[],
  options?: RoleCheckOptions,
): boolean {
  if (roles.length === 0) {
    return false;
  }
  const userRoles = resolveUserRoles(user, options);
  const userRolesSet = new Set(userRoles);
  return roles.every((role) => userRolesSet.has(role));
}
