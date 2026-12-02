import type { FieldAccess, FieldAccessArgs, TypeWithID } from "payload";

/**
Combines multiple field-level access rules with logical OR.

Evaluation semantics:
1. If any rule evaluates to `true`, access to the field is granted (`true`).
2. If all rules evaluate to `false`, access to the field is denied (`false`).
3. If no rules are provided, fails closed by returning `false`.

@param rules - One or more FieldAccess rules to evaluate.
@returns A composite FieldAccess rule.

@example
```typescript
{
  name: 'contactPhone',
  type: 'text',
  access: {
    read: fieldOr(
      requireFieldCapability('users:read_sensitive'),
      ({ req: { user }, doc }) => user?.id === doc?.id
    ),
  },
}
```
*/
export function fieldOr<TData extends TypeWithID = TypeWithID, TSiblingData = unknown>(
  ...rules: readonly FieldAccess<TData, TSiblingData>[]
): FieldAccess<TData, TSiblingData> {
  return async (arguments_: FieldAccessArgs<TData, TSiblingData>) => {
    if (rules.length === 0) {
      return false;
    }

    for (const rule of rules) {
      if ((await rule(arguments_)) === true) {
        return true;
      }
    }
    return false;
  };
}

/**
Combines multiple field-level access rules with logical AND.

Evaluation semantics:
1. If no rules are provided, fails closed by returning `false`.
2. If any rule evaluates to `false`, access to the field is denied (`false`).
3. If all rules evaluate to `true`, access to the field is granted (`true`).

@param rules - One or more FieldAccess rules to evaluate.
@returns A composite FieldAccess rule.

@example
```typescript
{
  name: 'billingAddress',
  type: 'text',
  access: {
    update: fieldAnd(
      requireFieldAuth(),
      requireFieldCapability('orders:update')
    ),
  },
}
```
*/
export function fieldAnd<TData extends TypeWithID = TypeWithID, TSiblingData = unknown>(
  ...rules: readonly FieldAccess<TData, TSiblingData>[]
): FieldAccess<TData, TSiblingData> {
  return async (arguments_: FieldAccessArgs<TData, TSiblingData>) => {
    if (rules.length === 0) {
      return false;
    }

    for (const rule of rules) {
      if ((await rule(arguments_)) !== true) {
        return false;
      }
    }
    return true;
  };
}

/**
Inverts the outcome of a field-level access rule.

@param rule - A FieldAccess rule to invert.
@returns An inverted FieldAccess rule.

@example
```typescript
{
  name: 'guestToken',
  type: 'text',
  access: {
    read: fieldNot(requireFieldRole('customer')),
  },
}
```
*/
export function fieldNot<TData extends TypeWithID = TypeWithID, TSiblingData = unknown>(
  rule: FieldAccess<TData, TSiblingData>,
): FieldAccess<TData, TSiblingData> {
  return async (arguments_: FieldAccessArgs<TData, TSiblingData>) => {
    const isResult = await rule(arguments_);
    if (typeof isResult !== "boolean") {
      throw new TypeError(
        "[RBAC] fieldNot() combinator requires a boolean-returning FieldAccess rule.",
      );
    }
    return !isResult;
  };
}
