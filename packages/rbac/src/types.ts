import type {
  Access,
  AccessArgs,
  FieldAccess,
  FieldAccessArgs,
  SelectField,
  TypeWithID,
  Where,
} from "payload";

/**
Wildcard capability tokens.
- `'*'`: grants access to all capabilities.
- `${string}:*`: grants access to all actions within a domain (e.g. `'orders:*'`).
*/
export type WildcardCapability = "*" | `${string}:*`;

/**
Definition of a single role including its granted capabilities, optional label,
and parent roles from which it inherits capabilities.
*/
export interface RoleDefinition<
  TCapability extends string = string,
  TRole extends string = string,
> {
  /**
  Human-readable label for admin UI or displays, supporting plain string or i18n dictionary.
  */
  readonly label?: string | Record<string, string>;

  /**
  Optional description explaining the responsibilities of this role.
  */
  readonly description?: string;

  /**
  Capabilities directly assigned to this role.
  Supports specific capabilities, domain wildcards (`'orders:*'`), and full wildcard (`'*'`).
  */
  readonly capabilities: readonly (TCapability | WildcardCapability)[];

  /**
  Other roles whose capabilities are inherited by this role.
  */
  readonly inherits?: readonly NoInfer<TRole>[];
}

/**
Dictionary mapping role identifiers to their definitions.
*/
export type RolesConfig<
  TRole extends string = string,
  TCapability extends string = string,
> = Record<TRole, RoleDefinition<TCapability, NoInfer<TRole>>>;

/**
Generic representation of a user entity with potential role and capability assignments.
*/
export interface UserLike {
  readonly id?: string | number;
  readonly email?: string | null;
  readonly collection?: string | null;
  readonly role?: string | null;
  readonly roles?: readonly (string | null | undefined)[] | null;
  readonly capabilities?: readonly string[] | null;
  readonly [key: string]: unknown;
}

/**
Options used to customize authentication checks.
*/
export interface AuthCheckOptions {
  /**
  Restricts authentication to users belonging to the specified Payload auth collection slug
  (matched against `user.collection`). Pass `null` to disable collection filtering even when
  a global `userCollectionSlug` is configured.
  */
  readonly userCollectionSlug?: string | null;
}

/**
Options used to customize the behavior of capability checks.
*/
export interface CapabilityCheckOptions<
  TRole extends string = string,
  TCapability extends string = string,
> {
  /**
  Custom roles configuration. If omitted, the globally registered configuration is used.
  */
  readonly roles?: RolesConfig<TRole, TCapability>;

  /**
  Name of the role that automatically bypasses capability checks (grants all capabilities).
  Disabled by default (`undefined`/`null`); configure explicitly (e.g. `'admin'`) to enable bypass.
  @default undefined
  */
  readonly superAdminRole?: TRole | null;

  /**
  Whether direct per-user capability overrides on `user.capabilities` are evaluated.
  Disabled by default (`false`) to prevent privilege escalation if a user document
  exposes an unprotected `capabilities` field.
  @default false
  */
  readonly allowDirectUserCapabilities?: boolean;

  /**
  Name of the role representing unauthenticated/anonymous visitors.
  If provided and user is null/undefined, resolves capabilities from this role.
  @default undefined
  */
  readonly anonymousRole?: TRole | null;

  /**
  Name of the field on the user object storing their role(s).
  Pass `null` to use default `'role'`/`'roles'` lookup without inheriting global config.
  @default 'role'
  */
  readonly rolesFieldName?: string | null;

  /**
  Restricts evaluation to users belonging to the specified Payload auth collection slug
  (matched against `user.collection`). Pass `null` to disable collection filtering even when
  a global `userCollectionSlug` is configured.
  */
  readonly userCollectionSlug?: string | null;
}

/**
Options used to customize the behavior of role checks.
*/
export interface RoleCheckOptions {
  /**
  Name of the field on the user object storing their role(s).
  Pass `null` to use default `'role'`/`'roles'` lookup without inheriting global config.
  @default 'role'
  */
  readonly rolesFieldName?: string | null;

  /**
  Name of the role representing unauthenticated/anonymous visitors.
  If provided and user is null/undefined, resolveUserRoles returns this role.
  @default undefined
  */
  readonly anonymousRole?: string | null;

  /**
  Restricts evaluation to users belonging to the specified Payload auth collection slug
  (matched against `user.collection`). Pass `null` to disable collection filtering even when
  a global `userCollectionSlug` is configured.
  */
  readonly userCollectionSlug?: string | null;
}

/**
Configuration options for the RBAC plugin.
*/
export interface RbacPluginOptions<
  TRole extends string = string,
  TCapability extends string = string,
> {
  /**
  Map of roles and their capability sets.
  */
  readonly roles: RolesConfig<TRole, TCapability>;

  /**
  Optional exhaustive list of valid capabilities for verification or documentation.
  */
  readonly capabilities?: readonly TCapability[];

  /**
  Default role to assign to new users when not explicitly specified.
  */
  readonly defaultRole?: NoInfer<TRole>;

  /**
  Role that bypasses all capability checks (has wildcard access).
  Disabled by default; set explicitly (e.g. `'admin'`) to enable super-admin bypass.
  @default undefined
  */
  readonly superAdminRole?: NoInfer<TRole> | null;

  /**
  Whether to also grant direct capabilities stored on `user.capabilities`.
  Disabled by default (`false`); enable only when `user.capabilities` is strictly write-protected.
  @default false
  */
  readonly allowDirectUserCapabilities?: boolean;

  /**
  Role representing unauthenticated/anonymous public visitors.
  When user is null/undefined, this role's capabilities are granted.
  @default undefined
  */
  readonly anonymousRole?: NoInfer<TRole> | null;

  /**
  Slug of the user collection to integrate with.
  @default 'users'
  */
  readonly userCollectionSlug?: string;

  /**
  Name of the field in the user collection storing the role (or roles).
  @default 'role'
  */
  readonly rolesFieldName?: string;

  /**
  Whether to automatically create or synchronize the user collection's root role `select`
  field with the roles configured in this plugin (applying write protection by default).
  @default false
  */
  readonly syncUserRolesField?: boolean;

  /**
  Optional overrides merged into the synchronized/created role `select` field when
  `syncUserRolesField` is enabled (e.g. `admin: { position: 'sidebar' }`, `hasMany: true`,
  `label`, or custom `access`).
  */
  readonly roleFieldOverrides?: Partial<Omit<SelectField, "name" | "type">>;
}

/**
Typed Payload Access function type alias for convenient readability.
*/
export type RbacAccess<TData = unknown> = Access<TData>;

/**
Payload Access argument bundle for readability.
*/
export type RbacAccessArguments<TData = unknown> = AccessArgs<TData>;

/**
Typed Payload FieldAccess function type alias.
*/
export type RbacFieldAccess<
  TData extends TypeWithID = TypeWithID,
  TSiblingData = unknown,
> = FieldAccess<TData, TSiblingData>;

/**
Payload FieldAccess argument bundle.
*/
export type RbacFieldAccessArguments<
  TData extends TypeWithID = TypeWithID,
  TSiblingData = unknown,
> = FieldAccessArgs<TData, TSiblingData>;

/**
Payload Where query condition.
*/
export type RbacWhere = Where;

/**
Re-export Payload plugin and field types.
*/

export { type Config, type FieldAccess, type FieldAccessArgs, type TypeWithID } from "payload";
