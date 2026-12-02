/**
Resolves the user relationship ID for `audit-logs.user`, ensuring it only links
users belonging to the configured `usersCollectionSlug`.

In multi-auth-collection Payload apps (e.g. `users` + `customers`), linking a
foreign auth collection's ID to the `users` relationship causes either false
attribution (integer IDs) or foreign-key / transaction failures (UUIDs).
*/
export function resolveAuditUserRelationshipId(
  user: unknown,
  usersCollectionSlug: string,
): string | number | undefined {
  if (!user || typeof user !== "object") {
    return undefined;
  }

  const record = user as { id?: string | number; collection?: unknown };
  if (record.id === undefined || record.id === null) {
    return undefined;
  }

  if (Object.hasOwn(record, "collection") && record.collection !== usersCollectionSlug) {
    return undefined;
  }

  return record.id;
}

/**
Resolves a display identifier (`email`, `name`, or stringified `id`) for the
authenticated actor, falling back to `fallback` when no user is present.
*/
export function resolveAuditUserEmail(user: unknown, fallback = "System"): string {
  if (!user || typeof user !== "object") {
    return fallback;
  }

  const record = user as { email?: string; name?: string; id?: string | number };
  if (typeof record.email === "string" && record.email.length > 0) {
    return record.email;
  }
  if (typeof record.name === "string" && record.name.length > 0) {
    return record.name;
  }
  if (record.id !== undefined && record.id !== null) {
    return String(record.id);
  }

  return fallback;
}
