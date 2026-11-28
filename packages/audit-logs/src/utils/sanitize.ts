/**
Standard fields containing sensitive credentials or authentication tokens
that must be stripped from all audit logs by default.
*/
export const DEFAULT_SENSITIVE_FIELDS: readonly string[] = [
  "password",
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
  "token",
  "secret",
  "clientSecret",
  "accessToken",
  "refreshToken",
  "idToken",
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

/**
Deeply sanitizes a value by stripping out sensitive keys from objects and arrays.

@param value - The raw input data to sanitize.
@param excludedFields - The set of case-sensitive field names to redact or omit.
@returns A sanitized clone of the input value with excluded fields omitted.
*/
export function sanitizeData(
  value?: unknown,
  excludedFields: readonly string[] | string[] = DEFAULT_SENSITIVE_FIELDS,
): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeData(item, excludedFields));
  }

  if (typeof value === "object") {
    // Treat Date, RegExp, and other non-plain object primitives safely
    if (value instanceof Date) {
      return value.toISOString();
    }

    const output: Record<string, unknown> = {};
    const excludeSet = new Set(excludedFields);

    for (const [key, value_] of Object.entries(value as Record<string, unknown>)) {
      if (excludeSet.has(key)) {
        continue;
      }
      output[key] = sanitizeData(value_, excludedFields);
    }

    return output;
  }

  return value;
}
