import {
  getOwnNonEmptyString,
  getOwnProperty,
  isIdValue,
  isRecord,
} from "@payload-kit/internal-utils/guards";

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
  if (!isRecord(user)) {
    return undefined;
  }

  const id = getOwnProperty(user, "id");
  if (!isIdValue(id)) {
    return undefined;
  }

  const collection = getOwnProperty(user, "collection");
  return collection === undefined || collection === usersCollectionSlug ? id : undefined;
}

/**
Resolves the stringified identifier of an authenticated actor (preserving numeric `0`),
or `undefined` when no valid ID is present.
*/
export function resolveAuditUserId(user: unknown): string | undefined {
  if (!isRecord(user)) {
    return undefined;
  }

  const id = getOwnProperty(user, "id");
  return isIdValue(id) ? String(id) : undefined;
}

/**
Resolves a display identifier (`email`, `name`, or stringified `id`) for the
authenticated actor, falling back to `fallback` when no user is present.
*/
export function resolveAuditUserEmail(user: unknown, fallback = "System"): string {
  if (!isRecord(user)) {
    return fallback;
  }

  const email = getOwnNonEmptyString(user, "email");
  if (email) {
    return email;
  }

  const name = getOwnNonEmptyString(user, "name");
  if (name) {
    return name;
  }

  const id = getOwnProperty(user, "id");
  return isIdValue(id) ? String(id) : fallback;
}
