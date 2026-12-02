import { isDefaultAdminUser as isSharedDefaultAdminUser } from "@payload-kit/internal-utils/admin-access";

/**
Default administrator check used when no custom access control function is configured.
Supports both single-role (`user.role === "admin"`) and multi-role (`user.roles.includes("admin")`) schemas,
and rejects authenticated users originating from a different Payload auth collection.

@param user - Authenticated Payload user object from `req.user`.
@param expectedCollectionSlug - Expected auth collection slug (defaults to `"users"`).
@returns True when the user holds the `"admin"` role within the expected collection.
*/
export function isDefaultAdminUser(user: unknown, expectedCollectionSlug = "users"): boolean {
  return isSharedDefaultAdminUser(user, { expectedCollectionSlug });
}
