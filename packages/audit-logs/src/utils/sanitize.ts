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
  "totpBackupCodes",
  "totpLastUsedCounter",
  "totpChallengeNonce",
  "totpFailedAttempts",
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

const MAX_SANITIZE_DEPTH = 32;
const MAX_SANITIZE_NODES = 10_000;

/**
Property keys that must never be copied into sanitized audit payloads or diffs.
*/
export const FORBIDDEN_SANITIZE_KEYS: ReadonlySet<string> = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

interface SanitizeState {
  visitedNodes: number;
}

function sanitizeValue(
  value: unknown,
  excludeSet: ReadonlySet<string>,
  seen: WeakSet<object>,
  depth: number,
  state: SanitizeState,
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

  if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) {
    return "[Binary]";
  }

  if (seen.has(value)) {
    return "[Circular]";
  }

  if (depth >= MAX_SANITIZE_DEPTH) {
    return "[MaxDepth]";
  }

  state.visitedNodes += 1;
  if (state.visitedNodes > MAX_SANITIZE_NODES) {
    return "[Truncated]";
  }

  seen.add(value);
  try {
    if (Array.isArray(value)) {
      return value.map((item) => sanitizeValue(item, excludeSet, seen, depth + 1, state));
    }

    const output: Record<string, unknown> = {};
    for (const [key, value_] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_SANITIZE_KEYS.has(key) || excludeSet.has(key.toLowerCase())) {
        continue;
      }
      output[key] = sanitizeValue(value_, excludeSet, seen, depth + 1, state);
    }

    return output;
  } finally {
    seen.delete(value);
  }
}

/**
Internal helper that deeply sanitizes a value using a pre-normalized lowercase
set of excluded field names, avoiding repeated `Set` allocations in hot loops.
*/
export function sanitizeDataWithSet(
  value: unknown,
  normalizedExcluded: ReadonlySet<string>,
): unknown {
  return sanitizeValue(value, normalizedExcluded, new WeakSet<object>(), 0, { visitedNodes: 0 });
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
  return sanitizeDataWithSet(value, normalizedExcluded);
}

/**
Sanitizes a document snapshot by applying an optional `includeFields` allowlist first
(when configured) and then recursively stripping all excluded/sensitive fields.
*/
export function sanitizeSnapshot(
  document: Record<string, unknown>,
  excludedFields: readonly string[] | string[] = DEFAULT_SENSITIVE_FIELDS,
  includeFields?: readonly string[],
): unknown {
  if (!includeFields) {
    return sanitizeData(document, excludedFields);
  }

  const allowedDocument: Record<string, unknown> = {};
  for (const field of includeFields) {
    if (!FORBIDDEN_SANITIZE_KEYS.has(field) && Object.hasOwn(document, field)) {
      allowedDocument[field] = document[field];
    }
  }

  return sanitizeData(allowedDocument, excludedFields);
}
