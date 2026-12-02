# `@payload-kit/rbac`

Role-based access control and capability engine for Payload CMS with role inheritance, domain wildcards, collection and field guards, and `Where`-aware combinators.

## Install

```bash
pnpm add @payload-kit/rbac
```

Peer dependencies: `payload ^3.0.0`.

## Recommended setup (`createRbac`)

Define roles and capabilities once in a shared module with `createRbac()`, then register `rbac.plugin()` in `payload.config.ts` and reuse the typed guards in collections:

```ts
// src/access/rbac.ts
import { createRbac } from "@payload-kit/rbac";

export const rbac = createRbac({
  roles: {
    admin: { label: "Admin", capabilities: ["*"] },
    editor: {
      label: "Editor",
      capabilities: ["posts:*", "media:read", "media:create"],
      inherits: ["author"],
    },
    author: { label: "Author", capabilities: ["posts:read", "posts:create"] },
    public: { label: "Public", capabilities: ["posts:read"] },
  },
  defaultRole: "author",
  superAdminRole: "admin",
  anonymousRole: "public",
  rolesFieldName: "role",
});
```

Place the write-protected role field in your users collection with `rbac.roleField(overrides?)` (or standalone `createRoleField(options, overrides?)`):

```ts
// src/collections/Users.ts
import type { CollectionConfig } from "payload";
import { rbac } from "../access/rbac";

export const Users: CollectionConfig = {
  slug: "users",
  auth: true,
  fields: [rbac.roleField({ admin: { position: "sidebar" } })],
};
```

```ts
// payload.config.ts
import { buildConfig } from "payload";
import { rbac } from "./access/rbac";

export default buildConfig({
  plugins: [rbac.plugin()],
});
```

You can also call `rbacPlugin(options)` directly in `payload.config.ts` and import standalone guards (`requireCapability`, `requireRole`, etc.), which read from the global registry registered by `rbacPlugin`.

## Plugin options (`RbacPluginOptions<TRole, TCapability>`)

| Option                        | Type                              | Default     | Notes                                                                                             |
| ----------------------------- | --------------------------------- | ----------- | ------------------------------------------------------------------------------------------------- |
| `roles`                       | `RolesConfig<TRole, TCapability>` | required    | Map of role keys to `{ capabilities, label?, description?, inherits? }`                           |
| `capabilities`                | `readonly TCapability[]`          | `undefined` | Optional exhaustive list of valid capabilities                                                    |
| `defaultRole`                 | `TRole`                           | `undefined` | Default role applied by `createRoleField` / `rbac.roleField()`                                    |
| `superAdminRole`              | `TRole \| null`                   | `undefined` | Optional role that bypasses capability checks (opt-in; e.g. `"admin"`)                            |
| `allowDirectUserCapabilities` | `boolean`                         | `false`     | Opt-in to evaluate `user.capabilities` directly on user records                                   |
| `anonymousRole`               | `TRole \| null`                   | `undefined` | Optional role used when `user` is `null` or `undefined` (fail-closed)                             |
| `userCollectionSlug`          | `string`                          | `undefined` | Optional user collection slug enforced during runtime `user.collection` validation (fails closed) |
| `rolesFieldName`              | `string`                          | `"role"`    | User field storing a single role string or an array of roles                                      |

Place the role field explicitly anywhere in your users collection (`fields`, `tabs`, `row`, or `sidebar`) via `rbac.roleField(overrides?)` or standalone `createRoleField(options, overrides?)` — both apply default `access.create`/`access.update` protection automatically.

Capability wildcards:

- `"*"` grants every capability.
- `"domain:*"` (for example `"posts:*"`) grants every capability starting with `"posts:"`.

## Guards and combinators

### Collection-level guards

- `requireCapability(capabilityOrList, options?)` (`options.mode`: `"any"` | `"all"`)
- `requireRole(roleOrList, options?)`
- `requireAuth(options?)` (`options?: AuthCheckOptions` with `userCollectionSlug`)
- `allowAll` / `anyone`
- `denyAll` / `nobody`

### Collection-level combinators

- `or(...rules)`: returns `true` if any rule returns `true`; merges multiple `Where` objects with `{ or: [...] }`; returns `false` if all deny.
- `and(...rules)`: fails closed (`false`) if no rules are provided or any rule returns `false`/non-boolean/non-`Where`; merges multiple `Where` objects with `{ and: [...] }`; returns `true` if all allow.
- `not(rule)`: inverts boolean access rules only. Throws `TypeError` if `rule` returns a `Where` object.

```ts
// Example: allow users with orders:read_all, or restrict to their own orders
access: {
  read: rbac.or(
    rbac.requireCapability("orders:read_all"),
    ({ req: { user } }) => (user ? { owner: { equals: user.id } } : false),
  ),
  create: rbac.and(rbac.requireAuth(), rbac.requireCapability("orders:create")),
}
```

### Field-level guards and combinators

- Guards: `requireFieldCapability`, `requireFieldRole`, `requireFieldAuth(options?)`, `allowField` / `anyoneField`, `denyField` / `nobodyField`, `readOnlyField`, `systemOnlyField`
- Combinators: `fieldAnd`, `fieldOr`, `fieldNot`

### Imperative checkers and registry helpers

- Role checks: `hasRole`, `hasAnyRole`, `hasAllRoles`, `resolveUserRoles`
- Capability checks: `hasCapability`, `hasAnyCapability`, `hasAllCapabilities`, `doesMatchCapability`, `resolveRoleCapabilities`, `resolveUserCapabilities`
- Registry: `registerRbacConfig`, `getRbacConfig`, `resetRbacConfig`
