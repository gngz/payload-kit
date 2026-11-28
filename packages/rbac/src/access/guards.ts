import type { Access, AccessArgs } from "payload";

import type { RoleCheckOptions } from "../types";
import { hasCapabilityAccess, hasRoleAccess, type RequireCapabilityOptions } from "./shared";

export type { RequireCapabilityOptions } from "./shared";

const checkAuthenticated: Access = ({ req: { user } }: AccessArgs) => Boolean(user);

/**
Creates an access rule requiring that the requesting client is an authenticated user.

@returns A Payload Access function returning true if user is present, false otherwise.

@example
```typescript
export const Orders = {
  access: {
    create: requireAuth(),
  },
};
```
*/
export function requireAuth<TData = unknown>(): Access<TData> {
  return checkAuthenticated as Access<TData>;
}

/**
Creates an access rule requiring that the requesting user possesses one or more specified roles.

@param role - A single role name or array of acceptable roles.
@param options - Custom options for role extraction.
@returns A Payload Access rule returning boolean.

@example
```typescript
access: {
  delete: requireRole('admin'),
  update: requireRole(['admin', 'operator']),
}
```
*/
export function requireRole<TRole extends string = string, TData = unknown>(
  role: TRole | readonly TRole[],
  options?: RoleCheckOptions,
): Access<TData> {
  const rolesArray = Array.isArray(role) ? role : [role];

  return ({ req: { user } }: AccessArgs<TData>) => hasRoleAccess(user, rolesArray, options);
}

/**
Creates an access rule requiring that the requesting user possesses one or more specified capabilities.

@param capability - A single capability or array of capabilities.
@param options - Options for capability verification, including matching mode (`'any'` | `'all'`).
@returns A Payload Access rule returning boolean.

@example
```typescript
access: {
  read: requireCapability('orders:read'),
  update: requireCapability(['orders:update', 'orders:manage'], { mode: 'any' }),
}
```
*/
export function requireCapability<
  TCapability extends string = string,
  TRole extends string = string,
  TData = unknown,
>(
  capability: TCapability | readonly TCapability[],
  options?: RequireCapabilityOptions<TRole, TCapability>,
): Access<TData> {
  return ({ req: { user } }: AccessArgs<TData>) => hasCapabilityAccess(user, capability, options);
}

/**
Universal access rule that strictly denies collection or global access to everyone (public & authenticated).
Ideal for immutable collections, disabled actions (e.g. `delete: nobody`), or server-only models.

@returns Always returns `false`.
*/
export const nobody: Access = () => false;

/**
Universal access rule that permits public access to everyone.
Ideal for public-facing collections, marketing pages, site settings, or public legal documents.

@returns Always returns `true`.
*/
export const anyone: Access = () => true;

/**
Functional alias for `nobody`.
*/
export const denyAll = nobody;

/**
Functional alias for `anyone`.
*/
export const allowAll = anyone;
