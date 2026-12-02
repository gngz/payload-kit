/**
Options for {@link isDefaultAdminUser}.
*/
export interface DefaultAdminUserOptions {
  /**
  Expected Payload auth collection slug (defaults to `"users"`).
  Users authenticated from a different collection are rejected.
  */
  expectedCollectionSlug?: string;
  /**
  Primary role field name to inspect first (defaults to `"role"`, falling back to `"roles"`).
  */
  rolesField?: string;
}

/**
Default administrator check shared across `@payload-kit/*` plugins when no custom access control
function is configured.

Supports single-role (`user.role === "admin"`), multi-role (`user.roles.includes("admin")`), and
custom role field names while rejecting authenticated users originating from a different Payload
auth collection.

@param user - Authenticated Payload user object from `req.user`.
@param options - Optional expected collection slug and role field name.
@returns `true` when the user holds the `"admin"` role within the expected collection.
*/
export function isDefaultAdminUser(user: unknown, options: DefaultAdminUserOptions = {}): boolean {
  if (!user || typeof user !== "object") {
    return false;
  }

  const { expectedCollectionSlug = "users", rolesField } = options;
  const record = user as Record<string, unknown>;

  if (
    expectedCollectionSlug &&
    typeof record.collection === "string" &&
    record.collection !== expectedCollectionSlug
  ) {
    return false;
  }

  const candidate =
    rolesField && Object.hasOwn(record, rolesField)
      ? record[rolesField]
      : ((Object.hasOwn(record, "role") ? record.role : undefined) ??
        (Object.hasOwn(record, "roles") ? record.roles : undefined));

  return Array.isArray(candidate) ? candidate.includes("admin") : candidate === "admin";
}
