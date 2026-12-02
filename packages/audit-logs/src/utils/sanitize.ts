/**
Standard fields containing sensitive credentials or authentication tokens
that must be stripped from all audit logs by default.
*/
export const DEFAULT_SENSITIVE_FIELDS: readonly string[] = [
  "password",
  "passwordHash",
  "hash",
  "salt",
  "resetPasswordToken",
  "resetPasswordExpiration",
  "loginAttempts",
  "lockUntil",
  "_verificationToken",
  "sessions",
  "totpSecret",
  "totpSecretVerified",
  "apiKey",
  "apiKeyIndex",
  "api_key",
  "token",
  "secret",
  "secretKey",
  "secret_key",
  "privateKey",
  "private_key",
  "webhookSecret",
  "webhook_secret",
  "clientSecret",
  "client_secret",
  "accessToken",
  "access_token",
  "refreshToken",
  "refresh_token",
  "idToken",
  "id_token",
];

/**
Standard internal metadata fields that do not represent business logic changes
and are omitted from diff comparisons.
*/
export const DEFAULT_INTERNAL_FIELDS: readonly string[] = [
  "updatedAt",
  "createdAt",
  "id",
  "_id",
  "__v",
];

function sanitizeValue(
  value: unknown,
  excludeSet: ReadonlySet<string>,
  seen: WeakSet<object>,
): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value !== "object") {
    return value;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (seen.has(value)) {
    return "[Circular]";
  }

  seen.add(value);
  try {
    if (Array.isArray(value)) {
      return value.map((item) => sanitizeValue(item, excludeSet, seen));
    }

    const output: Record<string, unknown> = {};
    for (const [key, value_] of Object.entries(value as Record<string, unknown>)) {
      if (excludeSet.has(key.toLowerCase())) {
        continue;
      }
      output[key] = sanitizeValue(value_, excludeSet, seen);
    }

    return output;
  } finally {
    seen.delete(value);
  }
}

/**
Deeply sanitizes a value by stripping out sensitive keys from objects and arrays
using case-insensitive key matching.

@param value - The raw input data to sanitize.
@param excludedFields - Field names to redact or omit (matched case-insensitively).
@returns A sanitized clone of the input value with excluded fields omitted.
*/
export function sanitizeData(
  value?: unknown,
  excludedFields: readonly string[] | string[] = DEFAULT_SENSITIVE_FIELDS,
): unknown {
  const normalizedExcluded = new Set(excludedFields.map((field) => field.toLowerCase()));
  return sanitizeValue(value, normalizedExcluded, new WeakSet<object>());
}
