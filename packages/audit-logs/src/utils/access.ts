/**
Default administrator check used when no custom access control function is configured.
Supports both single-role (`user.role === "admin"`) and multi-role (`user.roles.includes("admin")`) schemas.

@param user - Authenticated Payload user object from `req.user`.
@returns True when the user holds the `"admin"` role.
*/
export function isDefaultAdminUser(user: unknown): boolean {
  if (!user || typeof user !== "object") {
    return false;
  }

  const record = user as Record<string, unknown>;
  const candidate = record.role ?? record.roles;

  return Array.isArray(candidate) ? candidate.includes("admin") : candidate === "admin";
}
