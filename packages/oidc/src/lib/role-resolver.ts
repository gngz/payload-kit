import type { Payload, PayloadRequest } from "payload";

import type { OidcRoleMappingConfig, OidcUserClaims } from "../types";

/**
Retrieves a nested value from an object using dot notation (e.g. `'realm_access.roles'`).

@param object - Source object.
@param path - Dot-delimited path string.
@returns Found value or undefined.
*/
export function getNestedProperty(object: Record<string, unknown>, path: string): unknown {
  const segments = path.split(".");
  let current: unknown = object;

  for (const segment of segments) {
    if (
      current === null ||
      current === undefined ||
      typeof current !== "object" ||
      segment === "__proto__" ||
      segment === "constructor" ||
      segment === "prototype"
    ) {
      return undefined;
    }
    if (Object.hasOwn(current, segment)) {
      current = Reflect.get(current, segment);
    } else {
      return undefined;
    }
  }

  return current;
}

/**
Parameters for the universal role resolution process.
*/
export interface ResolveRolesParameters<TRole = string> {
  claims: OidcUserClaims;
  existingUser?: Record<string, unknown>;
  roleMapping?: OidcRoleMappingConfig<TRole>;
  payload: Payload;
  req: PayloadRequest;
}

function resolveFallbackRoleValue<TRole>(
  matchedRoles: readonly TRole[],
  existingFieldValue: unknown,
  defaultRole: TRole | undefined,
  isArrayField: boolean,
  hasConfiguredMap: boolean,
): TRole | TRole[] | undefined {
  if (matchedRoles.length > 0 && matchedRoles[0] !== undefined) {
    return isArrayField ? [...matchedRoles] : matchedRoles[0];
  }

  // When an explicit group-to-role map is active, never preserve stale local
  // privileges for users removed from all mapped IdP groups: downgrade to
  // defaultRole when configured, or fail closed (undefined) otherwise.
  if (hasConfiguredMap) {
    if (defaultRole !== undefined) {
      return isArrayField ? [defaultRole] : defaultRole;
    }
    return undefined;
  }

  if (isArrayField) {
    if (Array.isArray(existingFieldValue) && existingFieldValue.length > 0) {
      return existingFieldValue as TRole[];
    }
    return defaultRole === undefined ? undefined : [defaultRole];
  }

  return (existingFieldValue ?? "") === "" ? defaultRole : (existingFieldValue as TRole);
}

/**
Universal RBAC role resolver.

Resolves user role fields dynamically to ensure complete compatibility
with any RBAC architecture (single role, array of roles, custom capability engines).
Fails closed (`undefined`) when no group maps to a role and no `defaultRole` is configured
for a new user.

@param parameters - Role resolution parameters.
@returns Object with field updates to apply to the user document, or `undefined` if no role could be resolved.
*/
export async function resolveUserRoleData<TRole = string>(
  parameters: ResolveRolesParameters<TRole>,
): Promise<Record<string, unknown> | undefined> {
  const { claims, existingUser, roleMapping, payload, req } = parameters;

  // 1. If a custom resolver function was provided, give it full precedence
  if (roleMapping?.resolveUserRoles) {
    return roleMapping.resolveUserRoles({
      claims,
      existingUser,
      payload,
      req,
    });
  }

  const claimPath = roleMapping?.claim ?? "groups";
  const userField = roleMapping?.userField ?? "role";
  const defaultRole = roleMapping?.defaultRole;
  const mappingTable = roleMapping?.map ?? {};

  // Extract raw group or role values from the claim path
  const rawClaimValue = getNestedProperty(claims, claimPath);
  const groups: string[] = Array.isArray(rawClaimValue)
    ? rawClaimValue.filter((value): value is string => typeof value === "string")
    : typeof rawClaimValue === "string"
      ? [rawClaimValue]
      : [];

  // Match against mapping table using Object.hasOwn to prevent prototype-chain lookups
  const matchedRoleSet = new Set<TRole>();
  for (const group of groups) {
    if (!Object.hasOwn(mappingTable, group)) {
      continue;
    }

    const mapped = mappingTable[group];
    if (mapped !== undefined) {
      matchedRoleSet.add(mapped);
    }
  }

  const matchedRoles = [...matchedRoleSet];

  // Determine whether existing user's field is an array
  const existingFieldValue = existingUser ? existingUser[userField] : undefined;
  const isArrayField = Array.isArray(existingFieldValue) || userField.endsWith("s");

  const hasConfiguredMap = Object.keys(mappingTable).length > 0;
  const resolvedValue = resolveFallbackRoleValue(
    matchedRoles,
    existingFieldValue,
    defaultRole,
    isArrayField,
    hasConfiguredMap,
  );

  return resolvedValue === undefined ? undefined : { [userField]: resolvedValue };
}
