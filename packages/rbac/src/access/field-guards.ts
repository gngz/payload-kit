import type { FieldAccess, FieldAccessArgs, TypeWithID } from "payload";

import { isUserFromAllowedCollection } from "../roles/checker";
import type { AuthCheckOptions, RoleCheckOptions, UserLike } from "../types";
import { hasCapabilityAccess, hasRoleAccess, type RequireCapabilityOptions } from "./shared";

const checkFieldAuthenticated: FieldAccess<TypeWithID, unknown> = ({
  req: { user },
}: FieldAccessArgs<TypeWithID, unknown>) =>
  isUserFromAllowedCollection(user as UserLike | null | undefined);

/**
Creates a field-level access rule requiring that the requesting client is an authenticated user.
When `userCollectionSlug` is configured (either in `options` or in the global RBAC config),
only users from that auth collection are accepted.

@param options - Optional authentication check overrides (e.g., `userCollectionSlug`).
@returns A Payload FieldAccess function returning true if an eligible user is authenticated, false otherwise.
*/
export function requireFieldAuth<TData extends TypeWithID = TypeWithID, TSiblingData = unknown>(
  options?: AuthCheckOptions,
): FieldAccess<TData, TSiblingData> {
  return options
    ? ({ req: { user } }: FieldAccessArgs<TData, TSiblingData>) =>
        isUserFromAllowedCollection(user as UserLike | null | undefined, options.userCollectionSlug)
    : (checkFieldAuthenticated as FieldAccess<TData, TSiblingData>);
}

/**
Creates a field-level access rule requiring that the requesting user possesses one or more specified roles.

@param role - A single role name or array of acceptable roles.
@param options - Custom options for role extraction.
@returns A Payload FieldAccess rule returning boolean.
*/
export function requireFieldRole<
  TRole extends string = string,
  TData extends TypeWithID = TypeWithID,
  TSiblingData = unknown,
>(role: TRole | readonly TRole[], options?: RoleCheckOptions): FieldAccess<TData, TSiblingData> {
  const rolesArray = Array.isArray(role) ? role : [role];

  return ({ req: { user } }: FieldAccessArgs<TData, TSiblingData>) =>
    hasRoleAccess(user, rolesArray, options);
}

/**
Creates a field-level access rule requiring that the requesting user possesses one or more specified capabilities.

@param capability - A single capability or array of capabilities.
@param options - Options for capability verification, including matching mode (`'any'` | `'all'`).
@returns A Payload FieldAccess rule returning boolean.
*/
export function requireFieldCapability<
  TCapability extends string = string,
  TRole extends string = string,
  TData extends TypeWithID = TypeWithID,
  TSiblingData = unknown,
>(
  capability: TCapability | readonly TCapability[],
  options?: RequireCapabilityOptions<TRole, TCapability>,
): FieldAccess<TData, TSiblingData> {
  return ({ req: { user } }: FieldAccessArgs<TData, TSiblingData>) =>
    hasCapabilityAccess(user, capability, options);
}

/**
Universal field access rule that strictly denies field access to everyone (public & authenticated).

@returns Always returns `false`.
*/
export const nobodyField: FieldAccess = () => false;

/**
Universal field access rule that permits field access to everyone.

@returns Always returns `true`.
*/
export const anyoneField: FieldAccess = () => true;

/**
Functional alias for `nobodyField`.
*/
export const denyField = nobodyField;

/**
Functional alias for `anyoneField`.
*/
export const allowField = anyoneField;

/**
Configures field access for a strictly read-only field (cannot be created or updated via API).
The field remains readable according to the collection's read access rules, but API writes are denied.

@returns Field access object with create and update set to `nobodyField`.
*/
export function readOnlyField<TData extends TypeWithID = TypeWithID, TSiblingData = unknown>(): {
  create: FieldAccess<TData, TSiblingData>;
  update: FieldAccess<TData, TSiblingData>;
} {
  return {
    create: nobodyField as FieldAccess<TData, TSiblingData>,
    update: nobodyField as FieldAccess<TData, TSiblingData>,
  };
}

/**
Configures field access for an internal system field that cannot be read, created, or updated via public API.
Only local server operations (with `overrideAccess: true` or internal services) can access or modify it.

@returns Field access object with create, read, and update set to `nobodyField`.
*/
export function systemOnlyField<TData extends TypeWithID = TypeWithID, TSiblingData = unknown>(): {
  create: FieldAccess<TData, TSiblingData>;
  read: FieldAccess<TData, TSiblingData>;
  update: FieldAccess<TData, TSiblingData>;
} {
  return {
    create: nobodyField as FieldAccess<TData, TSiblingData>,
    read: nobodyField as FieldAccess<TData, TSiblingData>,
    update: nobodyField as FieldAccess<TData, TSiblingData>,
  };
}
