import type { Config, Field, FieldAccess, Plugin, SelectField, TypeWithID } from "payload";

import { and, not, or } from "./access/combinators";
import { fieldAnd, fieldNot, fieldOr } from "./access/field-combinators";
import {
  nobodyField,
  requireFieldAuth,
  requireFieldCapability,
  requireFieldRole,
} from "./access/field-guards";
import { requireAuth, requireCapability, requireRole } from "./access/guards";
import { hasAllCapabilities, hasAnyCapability, hasCapability } from "./capabilities/checker";
import { doesMatchCapability } from "./capabilities/matcher";
import { resolveRoleCapabilities, resolveUserCapabilities } from "./capabilities/resolver";
import { registerRbacConfig } from "./registry";
import { hasAllRoles, hasAnyRole, hasRole, resolveUserRoles } from "./roles/checker";
import type {
  AuthCheckOptions,
  CapabilityCheckOptions,
  RbacPluginOptions,
  RoleCheckOptions,
  UserLike,
} from "./types";

/**
Creates and initializes the Payload CMS RBAC (Role-Based Access Control) plugin.

@param options - Configuration options defining roles, capabilities, and defaults.
@returns A Payload plugin function.

@example
```typescript
// In payload.config.ts:
export default buildConfig({
  plugins: [
    rbacPlugin({
      roles: {
        admin: { capabilities: ['*'], label: 'Administrador' },
        operator: { capabilities: ['orders:read', 'orders:update'], label: 'Operador' },
        customer: { capabilities: ['orders:create'], label: 'Cliente' },
      },
      defaultRole: 'customer',
      superAdminRole: 'admin',
    }),
  ],
});
```
*/
/**
Builds a write-protected Payload `select` field for user roles, ready to be placed
anywhere in your users collection (`fields`, `tabs`, `row`, or `sidebar`).

Defaults `access.create` and `access.update` to `superAdminRole` (or `nobodyField`
when no `superAdminRole` is configured), while preserving any custom access overrides.

@param options - RBAC plugin options defining roles, default role, and field name.
@param overrides - Optional Payload `SelectField` overrides (e.g. `admin`, `hasMany`, `label`, `access`).
@returns A configured Payload `SelectField`.
*/
export function createRoleField<TRole extends string = string, TCapability extends string = string>(
  options: RbacPluginOptions<TRole, TCapability>,
  overrides?: Partial<Omit<SelectField, "name" | "type">>,
): SelectField {
  const rolesFieldName = options.rolesFieldName ?? "role";

  const roleOptions = Object.entries(options.roles).map(([roleKey, roleDefinition]) => ({
    label: (roleDefinition as { label?: string | Record<string, string> }).label ?? roleKey,
    value: roleKey,
  }));

  const defaultWriteAccess: FieldAccess = options.superAdminRole
    ? requireFieldRole(options.superAdminRole, {
        rolesFieldName: options.rolesFieldName ?? null,
        userCollectionSlug: options.userCollectionSlug ?? null,
      })
    : nobodyField;

  return {
    ...overrides,
    name: rolesFieldName,
    type: "select",
    options: roleOptions,
    defaultValue: overrides?.defaultValue ?? options.defaultRole,
    access: {
      ...overrides?.access,
      create: overrides?.access?.create ?? defaultWriteAccess,
      update: overrides?.access?.update ?? defaultWriteAccess,
    },
  } as SelectField;
}

export function rbacPlugin<TRole extends string = string, TCapability extends string = string>(
  options: RbacPluginOptions<TRole, TCapability>,
): Plugin {
  // Register the configuration in the global runtime registry
  registerRbacConfig(options);

  return (incomingConfig: Config): Config => {
    const config: Config = { ...incomingConfig };

    if (!options.syncUserRolesField || !Array.isArray(config.collections)) {
      return config;
    }

    const userCollectionSlug = options.userCollectionSlug ?? "users";
    const rolesFieldName = options.rolesFieldName ?? "role";
    const overrides = options.roleFieldOverrides;

    config.collections = config.collections.map((collection) => {
      if (collection.slug !== userCollectionSlug) {
        return collection;
      }

      const existingIndex = collection.fields.findIndex(
        (field) => "name" in field && field.name === rolesFieldName && field.type === "select",
      );
      const existingField =
        existingIndex === -1 ? undefined : (collection.fields[existingIndex] as SelectField);

      const mergedOverrides: Partial<Omit<SelectField, "name" | "type">> = {
        ...existingField,
        ...overrides,
        defaultValue: overrides?.defaultValue ?? options.defaultRole ?? existingField?.defaultValue,
        access: {
          ...existingField?.access,
          ...overrides?.access,
        },
      };

      const roleField = createRoleField(options, mergedOverrides);

      const updatedFields: Field[] =
        existingIndex === -1
          ? [...collection.fields, roleField]
          : collection.fields.map((field, index) => (index === existingIndex ? roleField : field));

      return {
        ...collection,
        fields: updatedFields,
      };
    });

    return config;
  };
}

/**
Creates an isolated, type-safe suite of RBAC helper functions bound to a specific configuration.

@param options - Configuration options for the isolated instance.
@returns An object containing bound checkers, access guards, and combinators.

@example
```typescript
const rbac = createRbac({
  roles: {
    admin: { capabilities: ['*'] },
    editor: { capabilities: ['articles:*'] },
  },
});

const canEdit = rbac.hasCapability(user, 'articles:publish');
```
*/
export function createRbac<TRole extends string = string, TCapability extends string = string>(
  options: RbacPluginOptions<TRole, TCapability>,
) {
  // Explicitly normalize omitted options so isolated instances never inherit
  // settings from the global rbacPlugin() registry.
  const isolatedRolesFieldName = options.rolesFieldName ?? null;
  const isolatedAnonymousRole = options.anonymousRole ?? null;
  const isolatedSuperAdminRole = options.superAdminRole ?? null;
  const isolatedAllowDirectUserCapabilities = options.allowDirectUserCapabilities ?? false;
  const isolatedUserCollectionSlug = options.userCollectionSlug ?? null;

  return {
    options,
    plugin: () => rbacPlugin(options),
    roleField: (overrides?: Partial<Omit<SelectField, "name" | "type">>) =>
      createRoleField(options, overrides),
    resolveRoles: (user: UserLike | null | undefined) =>
      resolveUserRoles(user, {
        rolesFieldName: isolatedRolesFieldName,
        anonymousRole: isolatedAnonymousRole,
        userCollectionSlug: isolatedUserCollectionSlug,
      }),
    hasRole: (
      user: UserLike | null | undefined,
      role: TRole | (string & {}),
      checkOptions?: RoleCheckOptions,
    ) =>
      hasRole(user, role, {
        rolesFieldName: isolatedRolesFieldName,
        anonymousRole: isolatedAnonymousRole,
        userCollectionSlug: isolatedUserCollectionSlug,
        ...checkOptions,
      }),
    hasAnyRole: (
      user: UserLike | null | undefined,
      roles: readonly (TRole | (string & {}))[],
      checkOptions?: RoleCheckOptions,
    ) =>
      hasAnyRole(user, roles, {
        rolesFieldName: isolatedRolesFieldName,
        anonymousRole: isolatedAnonymousRole,
        userCollectionSlug: isolatedUserCollectionSlug,
        ...checkOptions,
      }),
    hasAllRoles: (
      user: UserLike | null | undefined,
      roles: readonly (TRole | (string & {}))[],
      checkOptions?: RoleCheckOptions,
    ) =>
      hasAllRoles(user, roles, {
        rolesFieldName: isolatedRolesFieldName,
        anonymousRole: isolatedAnonymousRole,
        userCollectionSlug: isolatedUserCollectionSlug,
        ...checkOptions,
      }),
    hasCapability: (
      user: UserLike | null | undefined,
      capability: TCapability | (string & {}),
      checkOptions?: CapabilityCheckOptions<TRole, TCapability>,
    ) =>
      hasCapability(user, capability, {
        roles: options.roles,
        superAdminRole: isolatedSuperAdminRole,
        anonymousRole: isolatedAnonymousRole,
        rolesFieldName: isolatedRolesFieldName,
        allowDirectUserCapabilities: isolatedAllowDirectUserCapabilities,
        userCollectionSlug: isolatedUserCollectionSlug,
        ...checkOptions,
      }),
    hasAnyCapability: (
      user: UserLike | null | undefined,
      capabilities: readonly (TCapability | (string & {}))[],
      checkOptions?: CapabilityCheckOptions<TRole, TCapability>,
    ) =>
      hasAnyCapability(user, capabilities, {
        roles: options.roles,
        superAdminRole: isolatedSuperAdminRole,
        anonymousRole: isolatedAnonymousRole,
        rolesFieldName: isolatedRolesFieldName,
        allowDirectUserCapabilities: isolatedAllowDirectUserCapabilities,
        userCollectionSlug: isolatedUserCollectionSlug,
        ...checkOptions,
      }),
    hasAllCapabilities: (
      user: UserLike | null | undefined,
      capabilities: readonly (TCapability | (string & {}))[],
      checkOptions?: CapabilityCheckOptions<TRole, TCapability>,
    ) =>
      hasAllCapabilities(user, capabilities, {
        roles: options.roles,
        superAdminRole: isolatedSuperAdminRole,
        anonymousRole: isolatedAnonymousRole,
        rolesFieldName: isolatedRolesFieldName,
        allowDirectUserCapabilities: isolatedAllowDirectUserCapabilities,
        userCollectionSlug: isolatedUserCollectionSlug,
        ...checkOptions,
      }),
    requireAuth: <TData = unknown>(authOptions?: AuthCheckOptions) =>
      requireAuth<TData>({
        userCollectionSlug: isolatedUserCollectionSlug,
        ...authOptions,
      }),
    requireRole: <TData = unknown>(
      role: TRole | readonly TRole[],
      checkOptions?: RoleCheckOptions,
    ) =>
      requireRole<TRole, TData>(role, {
        rolesFieldName: isolatedRolesFieldName,
        anonymousRole: isolatedAnonymousRole,
        userCollectionSlug: isolatedUserCollectionSlug,
        ...checkOptions,
      }),
    requireCapability: <TData = unknown>(
      capability: TCapability | readonly TCapability[],
      guardOptions?: CapabilityCheckOptions<TRole, TCapability> & {
        mode?: "any" | "all";
      },
    ) =>
      requireCapability<TCapability, TRole, TData>(capability, {
        roles: options.roles,
        superAdminRole: isolatedSuperAdminRole,
        anonymousRole: isolatedAnonymousRole,
        rolesFieldName: isolatedRolesFieldName,
        allowDirectUserCapabilities: isolatedAllowDirectUserCapabilities,
        userCollectionSlug: isolatedUserCollectionSlug,
        ...guardOptions,
      }),
    requireFieldAuth: <TData extends TypeWithID = TypeWithID, TSiblingData = unknown>(
      authOptions?: AuthCheckOptions,
    ) =>
      requireFieldAuth<TData, TSiblingData>({
        userCollectionSlug: isolatedUserCollectionSlug,
        ...authOptions,
      }),
    requireFieldRole: <TData extends TypeWithID = TypeWithID, TSiblingData = unknown>(
      role: TRole | readonly TRole[],
      checkOptions?: RoleCheckOptions,
    ) =>
      requireFieldRole<TRole, TData, TSiblingData>(role, {
        rolesFieldName: isolatedRolesFieldName,
        anonymousRole: isolatedAnonymousRole,
        userCollectionSlug: isolatedUserCollectionSlug,
        ...checkOptions,
      }),
    requireFieldCapability: <TData extends TypeWithID = TypeWithID, TSiblingData = unknown>(
      capability: TCapability | readonly TCapability[],
      guardOptions?: CapabilityCheckOptions<TRole, TCapability> & {
        mode?: "any" | "all";
      },
    ) =>
      requireFieldCapability<TCapability, TRole, TData, TSiblingData>(capability, {
        roles: options.roles,
        superAdminRole: isolatedSuperAdminRole,
        anonymousRole: isolatedAnonymousRole,
        rolesFieldName: isolatedRolesFieldName,
        allowDirectUserCapabilities: isolatedAllowDirectUserCapabilities,
        userCollectionSlug: isolatedUserCollectionSlug,
        ...guardOptions,
      }),
    and,
    or,
    not,
    fieldAnd,
    fieldOr,
    fieldNot,
    doesMatchCapability,
    resolveRoleCapabilities: (role: TRole) => resolveRoleCapabilities(role, options.roles),
    resolveUserCapabilities: (user: UserLike | null | undefined) =>
      resolveUserCapabilities(user, {
        roles: options.roles,
        anonymousRole: isolatedAnonymousRole,
        rolesFieldName: isolatedRolesFieldName,
        allowDirectUserCapabilities: isolatedAllowDirectUserCapabilities,
        userCollectionSlug: isolatedUserCollectionSlug,
      }),
  };
}
