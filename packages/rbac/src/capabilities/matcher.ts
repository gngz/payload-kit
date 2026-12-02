/**
Evaluates whether a granted capability pattern satisfies a requested capability.

Supported pattern formats:
- `'*'`: Global wildcard, matches any requested capability.
- `'domain:*'`: Domain wildcard, matches any capability starting with `'domain:'` (e.g., `'orders:*'` matches `'orders:create'`).
- `'exact:match'`: Exact match against requested capability.

@param grantedPattern - The capability or wildcard pattern possessed by the role or user.
@param requestedCapability - The specific capability required for an operation.
@returns True if the pattern satisfies the requested capability, false otherwise.

@example
```typescript
matchesCapability('*', 'orders:delete'); // true
matchesCapability('orders:*', 'orders:delete'); // true
matchesCapability('orders:read', 'orders:delete'); // false
```
*/
export function doesMatchCapability(grantedPattern: string, requestedCapability: string): boolean {
  const pattern = grantedPattern.trim();
  const requested = requestedCapability.trim();

  if (!pattern || !requested) {
    return false;
  }

  // Full wildcard or exact match
  if (pattern === "*" || pattern === requested) {
    return true;
  }

  // Domain prefix wildcard (e.g., 'orders:*' matches 'orders:create')
  if (pattern.endsWith(":*")) {
    const domainPrefix = pattern.slice(0, -1); // keeps 'orders:'
    return requested.startsWith(domainPrefix);
  }

  return false;
}
