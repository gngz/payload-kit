# @payload-kit/rbac

High-precision, type-safe **Role-Based Access Control (RBAC)** and Capability engine for **Payload CMS v3**.

Decouples business roles from atomic permissions (capabilities), supports role inheritance, domain wildcards (`domain:*`, `*`), and provides logical access combinators (`and`, `or`, `not`) with full support for Payload CMS Row-Level Security (`Where` query conditions).

---

## Key Features

- **Decoupled RBAC Architecture**: Define roles as collections of atomic capabilities instead of checking rigid role strings in collection access files.
- **Atomic Capabilities**: Check fine-grained permissions such as `orders:create`, `orders:read`, `stock:manage`.
- **Wildcards & Inheritance**: Full support for wildcard permissions (`'*'`), domain prefixes (`'orders:*'`), and multi-level role inheritance without circular dependencies.
- **Payload RLS Combinators**:
  - `or(...)`: Grants access if any rule returns `true`, merges row-level constraints with `{ or: [...] }`, or denies if all return `false`.
  - `and(...)`: Denies access immediately if any rule returns `false`, merges constraints with `{ and: [...] }`, or allows if all return `true`.
  - `not(...)`: Inverts boolean access decisions cleanly.
- **High Performance**: Pure in-memory capability resolution with zero extra database round-trips.
- **100% Type-Safe**: Full TypeScript autocomplete and compile-time type verification.

---

## Installation & Configuration

### 1. Register the Plugin in `payload.config.ts`

```typescript
import { rbacPlugin } from "./plugins/payload-plugin-rbac";

export const rbac = rbacPlugin({
  // 1. Define roles and their granted capabilities
  roles: {
    customer: {
      label: "Cliente",
      capabilities: ["orders:create", "orders:read-own"],
    },
    operator: {
      label: "Operador de Impressão",
      capabilities: ["orders:read", "orders:update", "stock:manage"],
      inherits: ["customer"], // Inherits customer capabilities
    },
    admin: {
      label: "Administrador",
      capabilities: ["*"], // Wildcard access to all capabilities
    },
  },

  // 2. Default role for new users
  defaultRole: "customer",

  // 3. Super-admin role with automatic bypass (defaults to 'admin')
  superAdminRole: "admin",
});
```

---

## Usage Guide

### 1. Protecting Collections with Access Guards and Combinators

The combinators (`or`, `and`, `not`) seamlessly merge boolean capabilities with Payload CMS Row-Level Security (`Where` query filters). Declarative constant guards (`nobody`, `anyone`) are also provided for common lockouts:

```typescript
import type { CollectionConfig } from "payload";
import {
  requireCapability,
  requireRole,
  requireAuth,
  nobody,
  anyone,
  or,
  and,
} from "@payload-kit/rbac";

export const PrintOrders: CollectionConfig = {
  slug: "print-orders",
  access: {
    // Read: Users with 'orders:read' see all orders; customers only see their own
    read: or(requireCapability("orders:read"), ({ req: { user } }) => ({
      "customer.email": {
        equals: user?.email,
      },
    })),

    // Create: Requires authentication AND 'orders:create' capability
    create: and(requireAuth(), requireCapability("orders:create")),

    // Update / Delete: Only users with explicit management capability
    update: requireCapability("orders:update"),
    delete: requireCapability("orders:delete"),
  },
  // ...
};

export const AuditLogs: CollectionConfig = {
  slug: "audit-logs",
  access: {
    // Immutable collection: completely lock out creation or updates via API
    create: nobody,
    update: nobody,
    delete: requireRole("admin"),
  },
};
```

### 2. Protecting Fields (Field-Level Access Control)

Protect specific fields against unauthorized reads or privilege escalation using declarative helpers like `readOnlyField()` or granular field guards:

```typescript
import {
  requireFieldAuth,
  requireFieldCapability,
  requireFieldRole,
  readOnlyField,
  systemOnlyField,
  nobodyField,
  fieldOr,
} from "@payload-kit/rbac";

export const Users = {
  slug: "users",
  fields: [
    {
      name: "role",
      type: "select",
      access: {
        // Prevent privilege escalation: only users with 'users:manage' can modify roles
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
      // Completely read-only field: can be read, but never created or updated via API
      name: "oidcSub",
      type: "text",
      access: readOnlyField(),
    },
    {
      // Sensitive system internal field: completely hidden and immutable via public API
      name: "paymentWebhookSecret",
      type: "text",
      access: systemOnlyField(),
    },
  ],
};
```

### 3. Functional Checkers in Server / UI Components

Check capabilities or roles directly in custom endpoints, hooks, or server actions:

```typescript
import { hasCapability, hasAnyCapability, hasRole } from "@payload-kit/rbac";

// Check single capability:
if (hasCapability(user, "stock:manage")) {
  // Allow spool adjustments
}

// Check any capability:
if (hasAnyCapability(user, ["orders:update", "orders:delete"])) {
  // Display administrative toolbar
}

// Check role:
if (hasRole(user, "admin")) {
  // Super-admin only operation
}
```

### 4. Isolated Instances with `createRbac`

If you need a scoped RBAC engine (for example, in a multi-tenant setup or micro-service):

```typescript
import { createRbac } from "@payload-kit/rbac";

const studioRbac = createRbac({
  roles: {
    viewer: { capabilities: ["models:view"] },
    designer: { capabilities: ["models:*"], inherits: ["viewer"] },
  },
});

const canExport = studioRbac.hasCapability(user, "models:export");
```

---

## API Reference

### Verifiers

- `hasRole(user, role, options?)`: Checks if user has a specific role.
- `hasAnyRole(user, roles, options?)`: Checks if user has at least one of the roles.
- `hasAllRoles(user, roles, options?)`: Checks if user has all listed roles.
- `hasCapability(user, capability, options?)`: Checks if user has capability (evaluating wildcards, inheritance, and super-admin bypass).
- `hasAnyCapability(user, capabilities, options?)`: Checks if user has at least one capability.
- `hasAllCapabilities(user, capabilities, options?)`: Checks if user has all listed capabilities.

### Collection-Level Access Guards & Combinators

- `nobody` / `denyAll`: Access guard that always denies access (`() => false`). Ideal for locking immutable collections.
- `anyone` / `allowAll`: Access guard that always allows access (`() => true`). Ideal for public collections.
- `requireAuth()`: Access guard requiring an authenticated user.
- `requireRole(role | role[])`: Access guard checking user roles.
- `requireCapability(capability | capability[], options?)`: Access guard checking user capabilities.
- `or(...rules)`: Logical OR merging boolean checks and Payload `Where` queries.
- `and(...rules)`: Logical AND merging boolean checks and Payload `Where` queries.
- `not(rule)`: Logical NOT inverting boolean access decisions.

### Field-Level Access Guards & Combinators

- `readOnlyField()`: Returns `{ create: nobodyField, update: nobodyField }`, making a field completely immutable via API.
- `systemOnlyField()`: Returns `{ create: nobodyField, read: nobodyField, update: nobodyField }`, hiding and locking an internal field from public API access.
- `nobodyField` / `denyField`: Field guard that always denies modification (`() => false`).
- `anyoneField` / `allowField`: Field guard that always allows modification (`() => true`).
- `requireFieldAuth()`: Field guard requiring an authenticated user.
- `requireFieldRole(role | role[])`: Field guard checking user roles.
- `requireFieldCapability(capability | capability[], options?)`: Field guard checking user capabilities (ideal for privilege escalation prevention on `role` fields).
- `fieldOr(...rules)`: Logical OR for boolean field checks.
- `fieldAnd(...rules)`: Logical AND for boolean field checks.
- `fieldNot(rule)`: Logical NOT for boolean field checks.

---

## License

MIT © ThreeStudio
