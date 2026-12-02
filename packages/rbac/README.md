# @payload-kit/rbac

Role-Based Access Control (RBAC) and capability engine for Payload CMS. Maps business roles to atomic capabilities with inheritance, domain wildcards (`orders:*`, `*`), collection and field access guards, and logical combinators (`and`, `or`, `not`) where `and`/`or` preserve Payload `Where` query constraints.

## Installation

```bash
pnpm add @payload-kit/rbac
```

Peer dependency: `payload` (`^3.0.0`).

## Usage

### 1. Register the plugin

```ts
import { buildConfig } from "payload";
import { rbacPlugin } from "@payload-kit/rbac";

export default buildConfig({
  plugins: [
    rbacPlugin({
      roles: {
        customer: {
          label: "Customer",
          capabilities: ["orders:create", "orders:read-own"],
        },
        operator: {
          label: "Operator",
          capabilities: ["orders:read", "orders:update", "inventory:manage"],
          inherits: ["customer"],
        },
        admin: {
          label: "Administrator",
          capabilities: ["*"],
        },
      },
      defaultRole: "customer",
      superAdminRole: "admin",
    }),
  ],
});
```

`superAdminRole` defaults to `"admin"` and bypasses capability checks. Capability resolution runs in memory with no extra database queries and handles circular inheritance safely.

### 2. Protect collections

Combinators (`or`, `and`) merge boolean capability checks with Payload Row-Level Security (`Where`) filters (`not` inverts boolean rules and throws a `TypeError` on `Where` clauses):

```ts
import type { CollectionConfig } from "payload";
import { and, nobody, or, requireAuth, requireCapability, requireRole } from "@payload-kit/rbac";

export const Orders: CollectionConfig = {
  slug: "orders",
  access: {
    read: or(requireCapability("orders:read"), ({ req: { user } }) => ({
      "customer.email": { equals: user?.email },
    })),
    create: and(requireAuth(), requireCapability("orders:create")),
    update: requireCapability("orders:update"),
    delete: requireCapability("orders:delete"),
  },
  fields: [],
};

export const AuditLogs: CollectionConfig = {
  slug: "audit-logs",
  access: {
    create: nobody,
    update: nobody,
    delete: requireRole("admin"),
  },
  fields: [],
};
```

### 3. Protect fields

Use field guards to restrict sensitive fields or prevent privilege escalation on role fields:

```ts
import {
  readOnlyField,
  requireFieldCapability,
  requireFieldRole,
  systemOnlyField,
} from "@payload-kit/rbac";

export const Users = {
  slug: "users",
  fields: [
    {
      name: "role",
      type: "select",
      access: {
        update: requireFieldCapability("users:manage"),
      },
    },
    {
      name: "internalNotes",
      type: "textarea",
      access: {
        read: requireFieldRole(["admin", "operator"]),
        update: requireFieldCapability("users:manage"),
      },
    },
    {
      name: "oidcSub",
      type: "text",
      access: readOnlyField(),
    },
    {
      name: "webhookSecret",
      type: "text",
      access: systemOnlyField(),
    },
  ],
};
```

### 4. Check capabilities in server code

```ts
import { hasAnyCapability, hasCapability, hasRole } from "@payload-kit/rbac";

if (hasCapability(user, "inventory:manage")) {
  // allow stock update
}

if (hasAnyCapability(user, ["orders:update", "orders:delete"])) {
  // show management actions
}

if (hasRole(user, "admin")) {
  // admin-only branch
}
```

### 5. Isolated instances with `createRbac`

When you need an RBAC engine scoped to a specific tenant or module instead of the global registry:

```ts
import { createRbac } from "@payload-kit/rbac";

const appRbac = createRbac({
  roles: {
    viewer: { capabilities: ["reports:view"] },
    editor: { capabilities: ["reports:*"], inherits: ["viewer"] },
  },
});

const canExport = appRbac.hasCapability(user, "reports:export");
```

## API reference

### Plugin options (`RbacPluginOptions`)

- `roles`: Map of role names to `{ label?, capabilities, inherits? }`.
- `capabilities`: Optional exhaustive list of valid capabilities.
- `defaultRole`: Default role assigned when syncing the user roles field.
- `superAdminRole`: Role that bypasses all capability checks (default `"admin"`; set to `null` to disable).
- `anonymousRole`: Optional role for unauthenticated visitors in role/capability checkers.
- `userCollectionSlug`: User collection slug for `syncUserRolesField` and runtime `user.collection` validation (default `"users"` for field sync).
- `rolesFieldName`: Field name storing the user role(s) (default `"role"`).
- `syncUserRolesField`: Automatically creates or syncs the root role `select` field on the user collection with write protection by default (default `false`).
- `roleFieldOverrides`: Optional `Partial<Omit<SelectField, "name" | "type">>` overrides merged into the role field when `syncUserRolesField` is enabled (e.g. `admin: { position: "sidebar" }`, `hasMany: true`, or custom `access`).
- `createRoleField(options, overrides?)` / `rbac.roleField(overrides?)`: Standalone field builder returning a write-protected `SelectField` that you can place anywhere in your users collection (`fields`, `tabs`, `row`, or `sidebar`).

### Role and capability checkers

- `hasRole(user, role, options?)`: Checks whether the user has the given role.
- `hasAnyRole(user, roles, options?)`: Checks whether the user has at least one listed role.
- `hasAllRoles(user, roles, options?)`: Checks whether the user has every listed role.
- `hasCapability(user, capability, options?)`: Evaluates wildcards, inheritance, and `superAdminRole`.
- `hasAnyCapability(user, capabilities, options?)`: Checks whether the user has at least one capability.
- `hasAllCapabilities(user, capabilities, options?)`: Checks whether the user has every listed capability.

### Collection guards and combinators

- `nobody` / `denyAll`: Always returns `false`.
- `anyone` / `allowAll`: Always returns `true`.
- `requireAuth()`: Requires an authenticated user.
- `requireRole(role | role[])`: Requires one of the listed roles.
- `requireCapability(capability | capability[], options?)`: Requires matching capability.
- `or(...rules)`: Returns `true` if any rule returns `true`, merges `Where` clauses with `{ or: [...] }`, or returns `false` if all deny.
- `and(...rules)`: Returns `false` if any rule returns `false`, merges `Where` clauses with `{ and: [...] }`, or returns `true` if all allow.
- `not(rule)`: Inverts a boolean access decision.

### Field guards and combinators

- `readOnlyField()`: Returns `{ create: nobodyField, update: nobodyField }`.
- `systemOnlyField()`: Returns `{ create: nobodyField, read: nobodyField, update: nobodyField }`.
- `nobodyField` / `denyField`: Always returns `false`.
- `anyoneField` / `allowField`: Always returns `true`.
- `requireFieldAuth()`, `requireFieldRole(role | role[])`, `requireFieldCapability(capability | capability[], options?)`: Field-level equivalents of the collection guards.
- `fieldOr(...rules)`, `fieldAnd(...rules)`, `fieldNot(rule)`: Boolean combinators for field access.

## License

MIT
