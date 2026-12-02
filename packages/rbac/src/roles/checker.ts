import { getRbacConfig } from "../registry";
import type { RoleCheckOptions, UserLike } from "../types";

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
  const fieldName =
    typeof optionsOrFieldName === "string"
      ? optionsOrFieldName
      : (options?.rolesFieldName ?? getRbacConfig()?.rolesFieldName ?? "role");

  if (!user || typeof user !== "object") {
    const anonymousRole =
      options?.anonymousRole === undefined ? getRbacConfig()?.anonymousRole : options.anonymousRole;

    return anonymousRole ? [anonymousRole] : [];
  }

  // Always inspect the configured fieldName first to prevent shadowing by unrelated properties
  const configuredValue = user[fieldName];
  if (Array.isArray(configuredValue)) {
    return configuredValue
      .filter((role): role is string => typeof role === "string" && role.trim().length > 0)
      .map((role) => role.trim());
  }

  if (typeof configuredValue === "string" && configuredValue.trim().length > 0) {
    return [configuredValue.trim()];
  }

  // Fallback to default Payload conventions when the configured field is absent
  if (Array.isArray(user.roles)) {
    return user.roles
      .filter((role): role is string => typeof role === "string" && role.trim().length > 0)
      .map((role) => role.trim());
  }

  return typeof user.role === "string" && user.role.trim().length > 0 ? [user.role.trim()] : [];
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
