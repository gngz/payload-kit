/**
Default administrator check used when no custom access control function is configured.
Supports both single-role (`user.role === "admin"`) and multi-role (`user.roles.includes("admin")`) schemas,
and rejects authenticated users originating from a different Payload auth collection.

@param user - Authenticated Payload user object from `req.user`.
@param expectedCollectionSlug - Expected auth collection slug (defaults to `"users"`).
@returns True when the user holds the `"admin"` role within the expected collection.
*/
export function isDefaultAdminUser(user: unknown, expectedCollectionSlug = "users"): boolean {
  if (!user || typeof user !== "object") {
    return false;
  }

  const record = user as Record<string, unknown>;
  if (
    expectedCollectionSlug &&
    typeof record.collection === "string" &&
    record.collection !== expectedCollectionSlug
  ) {
    return false;
  }

  const candidate = record.role ?? record.roles;

  return Array.isArray(candidate) ? candidate.includes("admin") : candidate === "admin";
}
