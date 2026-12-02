/**
Payload CMS Role-Based Access Control (RBAC) & Capability Plugin.

Provides a type-safe, declarative capability engine and Payload Access combinators.

@packageDocumentation
*/

// Core Plugin & Factory
export { createRbac, createRoleField, rbacPlugin } from "./plugin";

// Configuration Registry
export { getRbacConfig, registerRbacConfig, resetRbacConfig } from "./registry";

// Role Checkers
export { hasAllRoles, hasAnyRole, hasRole, resolveUserRoles } from "./roles/checker";

// Capability Checkers & Resolvers
export { hasAllCapabilities, hasAnyCapability, hasCapability } from "./capabilities/checker";
export { doesMatchCapability } from "./capabilities/matcher";
export { resolveRoleCapabilities, resolveUserCapabilities } from "./capabilities/resolver";

// Access Guards (Collection Level)
export {
  allowAll,
  anyone,
  denyAll,
  nobody,
  requireAuth,
  requireCapability,
  requireRole,
} from "./access/guards";

// Access Guards (Field Level)
export {
  allowField,
  anyoneField,
  denyField,
  nobodyField,
  readOnlyField,
  requireFieldAuth,
  requireFieldCapability,
  requireFieldRole,
  systemOnlyField,
} from "./access/field-guards";

// Logical Combinators (Collection Level)
export { and, not, or } from "./access/combinators";

// Logical Combinators (Field Level)
export { fieldAnd, fieldNot, fieldOr } from "./access/field-combinators";

// Type Definitions
export type { RequireCapabilityOptions } from "./access/guards";
export type {
  AuthCheckOptions,
  CapabilityCheckOptions,
  FieldAccess,
  FieldAccessArgs,
  RbacAccess,
  RbacAccessArguments,
  RbacFieldAccess,
  RbacFieldAccessArguments,
  RbacPluginOptions,
  RbacWhere,
  RoleCheckOptions,
  RoleDefinition,
  RolesConfig,
  TypeWithID,
  UserLike,
  WildcardCapability,
} from "./types";
