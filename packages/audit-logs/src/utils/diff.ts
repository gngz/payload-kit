import { isDeepStrictEqual } from "node:util";

import type { AuditDiff } from "../types";
import {
  DEFAULT_INTERNAL_FIELDS,
  DEFAULT_SENSITIVE_FIELDS,
  FORBIDDEN_SANITIZE_KEYS,
  sanitizeDataWithSet,
} from "./sanitize";

/**
Options for calculating differences between two documents.
*/
export interface DiffOptions {
  /**
  Fields to exclude from diff comparison.
  */
  excludeFields?: string[];

  /**
  Whitelist of fields to include in diff comparison.
  */
  includeFields?: string[];
}

/**
Calculates the delta between two document representations, producing a granular map
of changes with sensitive and internal fields filtered out.

@param previousDocument - The document state prior to modification.
@param currentDocument - The document state after modification.
@param options - Configuration options controlling exclusions and inclusions.
@returns An {@link AuditDiff} record representing all modified fields, or an empty object if identical.
*/
export function calculateDiff(
  previousDocument: Record<string, unknown> | undefined,
  currentDocument: Record<string, unknown> | undefined,
  options: DiffOptions = {},
): AuditDiff {
  const diff: AuditDiff = {};

  const allExcludedList = [
    ...DEFAULT_INTERNAL_FIELDS,
    ...DEFAULT_SENSITIVE_FIELDS,
    ...(options.excludeFields || []),
  ];
  const allExcludedLower = new Set(allExcludedList.map((field) => field.toLowerCase()));

  const includeSet = options.includeFields ? new Set(options.includeFields) : undefined;

  const allKeys = new Set([
    ...(previousDocument ? Object.keys(previousDocument) : []),
    ...(currentDocument ? Object.keys(currentDocument) : []),
  ]);

  for (const key of allKeys) {
    if (FORBIDDEN_SANITIZE_KEYS.has(key) || allExcludedLower.has(key.toLowerCase())) {
      continue;
    }

    if (includeSet && !includeSet.has(key)) {
      continue;
    }

    // Sanitize nested sensitive keys BEFORE comparing so changes limited to
    // redacted nested fields do not leak via empty before/after diffs.
    const sanitizedPrevious = sanitizeDataWithSet(previousDocument?.[key], allExcludedLower);
    const sanitizedCurrent = sanitizeDataWithSet(currentDocument?.[key], allExcludedLower);

    if (isDeepStrictEqual(sanitizedPrevious, sanitizedCurrent)) {
      continue;
    }

    diff[key] = {
      before: sanitizedPrevious,
      after: sanitizedCurrent,
    };
  }

  return diff;
}

const DEFAULT_INTERNAL_FIELDS_LOWER = new Set(
  DEFAULT_INTERNAL_FIELDS.map((field) => field.toLowerCase()),
);

/**
Detects top-level sensitive or explicitly excluded fields whose values changed
between `previousDocument` and `currentDocument`, returning only their field names
so security-critical updates (e.g. password changes, API key rotations, TOTP updates)
are still audited without recording secret values.
*/
export function getChangedSensitiveFields(
  previousDocument: Record<string, unknown> | undefined,
  currentDocument: Record<string, unknown> | undefined,
  options: DiffOptions = {},
): string[] {
  const changed: string[] = [];

  const sensitiveLower = new Set(
    [...DEFAULT_SENSITIVE_FIELDS, ...(options.excludeFields || [])].map((field) =>
      field.toLowerCase(),
    ),
  );
  const includeSet = options.includeFields ? new Set(options.includeFields) : undefined;

  const allKeys = new Set([
    ...(previousDocument ? Object.keys(previousDocument) : []),
    ...(currentDocument ? Object.keys(currentDocument) : []),
  ]);
  for (const key of allKeys) {
    const lowerKey = key.toLowerCase();
    if (
      FORBIDDEN_SANITIZE_KEYS.has(key) ||
      DEFAULT_INTERNAL_FIELDS_LOWER.has(lowerKey) ||
      !sensitiveLower.has(lowerKey)
    ) {
      continue;
    }

    if (includeSet && !includeSet.has(key)) {
      continue;
    }

    if (!isDeepStrictEqual(previousDocument?.[key], currentDocument?.[key])) {
      changed.push(key);
    }
  }

  return changed;
}

/**
Resolves the audit diff for an update operation, returning:
- the calculated field diff when tracked fields changed,
- redacted markers (`{ before: "[REDACTED]", after: "[REDACTED]" }`) when only sensitive
  fields changed (so password/API-key/TOTP updates remain auditable without leaking secrets), or
- `null` when nothing meaningful changed (no-op save that can be skipped).
*/
export function resolveUpdateAuditDiff(
  previousDocument: Record<string, unknown> | undefined,
  currentDocument: Record<string, unknown> | undefined,
  options: DiffOptions = {},
): AuditDiff | null {
  const diff = calculateDiff(previousDocument, currentDocument, options);
  if (Object.keys(diff).length > 0) {
    return diff;
  }

  const changedSensitiveFields = getChangedSensitiveFields(
    previousDocument,
    currentDocument,
    options,
  );
  return changedSensitiveFields.length === 0
    ? null
    : Object.fromEntries(
        changedSensitiveFields.map((field) => [
          field,
          { before: "[REDACTED]", after: "[REDACTED]" },
        ]),
      );
}
