import type { Access, AccessArgs, Where } from "payload";

/**
Combines multiple access rules with logical OR.

Evaluation semantics:
1. If any rule evaluates to `true` (unrestricted access), access is granted immediately (`true`).
2. If any rules return `Where` query constraints (row-level security filters):
   - If exactly one `Where` constraint exists, it is returned directly.
   - If multiple `Where` constraints exist, they are merged via `{ or: [...] }`.
3. If all rules evaluate to `false`, access is denied (`false`).

@param rules - One or more Payload Access rules to evaluate.
@returns A composite Payload Access rule.

@example
```typescript
// Grant access if user has orders:read_all capability, OR only to their own orders:
access: {
  read: or(
    requireCapability('orders:read_all'),
    ({ req: { user } }) => ({ 'customer.email': { equals: user?.email } })
  ),
}
```
*/
export function or<TData = unknown>(...rules: readonly Access<TData>[]): Access<TData> {
  return async (arguments_: AccessArgs<TData>) => {
    if (rules.length === 0) {
      return false;
    }

    const whereClauses: Where[] = [];
    for (const rule of rules) {
      const resultItem = await rule(arguments_);

      // 1. Any rule granting full access short-circuits and overrides all constraints
      if (resultItem === true) {
        return true;
      }

      // 2. Collect valid Where constraints
      if (typeof resultItem === "object" && resultItem !== null) {
        whereClauses.push(resultItem);
      }
    }

    // 3. No constraints and no truthy result -> deny
    if (whereClauses.length === 0) {
      return false;
    }

    // 4. Single constraint -> return as-is
    if (whereClauses.length === 1) {
      return whereClauses[0];
    }

    // 5. Multiple constraints -> combine using { or: [...] }
    return {
      or: whereClauses,
    };
  };
}

/**
Combines multiple access rules with logical AND.

Evaluation semantics:
1. If no rules are provided, fails closed by returning `false`.
2. If any rule evaluates to `false` or an unexpected non-boolean, non-object value (e.g. `undefined`, `null`), access is denied immediately (`false`).
3. If any rules return `Where` query constraints:
   - If exactly one `Where` constraint exists, it is returned directly.
   - If multiple `Where` constraints exist, they are merged via `{ and: [...] }`.
4. If all rules evaluate to `true` (and no `Where` constraints are returned), access is granted (`true`).

@param rules - One or more Payload Access rules to evaluate.
@returns A composite Payload Access rule.

@example
```typescript
// User must be authenticated AND have the capability to create:
access: {
  create: and(
    requireAuth(),
    requireCapability('orders:create')
  ),
}
```
*/
export function and<TData = unknown>(...rules: readonly Access<TData>[]): Access<TData> {
  return async (arguments_: AccessArgs<TData>) => {
    if (rules.length === 0) {
      return false;
    }

    const whereClauses: Where[] = [];
    for (const rule of rules) {
      const resultItem = await rule(arguments_);

      // 1. Explicit full access allows evaluation to proceed
      if (resultItem === true) {
        continue;
      }

      // 2. Collect valid Where constraints
      if (typeof resultItem === "object" && resultItem !== null) {
        whereClauses.push(resultItem);
        continue;
      }

      // 3. Fail closed on false or any unexpected falsy/non-Where return value
      return false;
    }

    // 4. If no Where constraints exist, all evaluated to true
    if (whereClauses.length === 0) {
      return true;
    }

    // 5. Single constraint -> return as-is
    if (whereClauses.length === 1) {
      return whereClauses[0];
    }

    // 6. Multiple constraints -> combine using { and: [...] }
    return {
      and: whereClauses,
    };
  };
}

/**
Inverts the outcome of a boolean access rule.

Note: Negating a Payload `Where` query condition is not supported because database-level
inverted filters cannot be generically inferred without schema reflection. For `Where` filters,
specify explicit query constraints instead.

@param rule - A boolean-returning Payload Access rule.
@returns An inverted Payload Access rule.
@throws {TypeError} If the evaluated rule returns a Where query object instead of a boolean.

@example
```typescript
access: {
  delete: not(requireRole('customer')),
}
```
*/
export function not<TData = unknown>(rule: Access<TData>): Access<TData> {
  return async (arguments_: AccessArgs<TData>) => {
    const result = await rule(arguments_);

    if (typeof result === "boolean") {
      return !result;
    }

    throw new TypeError(
      "The 'not' combinator only supports boolean access rules and cannot invert a Payload 'Where' query.",
    );
  };
}
