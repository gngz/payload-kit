import type { AuditDiff } from "../types";
import { DEFAULT_INTERNAL_FIELDS, DEFAULT_SENSITIVE_FIELDS, sanitizeData } from "./sanitize";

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
Compares two objects or primitive values to determine structural equality.

@param a - First value.
@param b - Second value.
@returns True if both values are deeply equivalent.
*/
function isEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) {
    return true;
  }

  if (a instanceof Date && b instanceof Date) {
    return a.getTime() === b.getTime();
  }

  if (typeof a === "object" && a !== null && typeof b === "object" && b !== null) {
    try {
      return JSON.stringify(a) === JSON.stringify(b);
    } catch {
      return false;
    }
  }

  return false;
}

/**
Calculates the delta between two document representations, producing a granular map
of changes with sensitive and internal fields filtered out.

@param previousDoc - The document state prior to modification.
@param currentDoc - The document state after modification.
@param options - Configuration options controlling exclusions and inclusions.
@returns An {@link AuditDiff} record representing all modified fields, or an empty object if identical.
*/
export function calculateDiff(
  previousDocument: Record<string, unknown> | undefined,
  currentDocument: Record<string, unknown> | undefined,
  options: DiffOptions = {},
): AuditDiff {
  const diff: AuditDiff = {};

  const previous = previousDocument || {};
  const current = currentDocument || {};

  const allExcluded = new Set([
    ...DEFAULT_INTERNAL_FIELDS,
    ...DEFAULT_SENSITIVE_FIELDS,
    ...(options.excludeFields || []),
  ]);

  const includeSet = options.includeFields ? new Set(options.includeFields) : undefined;

  const allKeys = new Set([...Object.keys(previous), ...Object.keys(current)]);

  for (const key of allKeys) {
    if (allExcluded.has(key)) {
      continue;
    }

    if (includeSet && !includeSet.has(key)) {
      continue;
    }

    const previousValue = previous[key];
    const currentValue = current[key];

    if (!isEqual(previousValue, currentValue)) {
      diff[key] = {
        before: sanitizeData(previousValue, [...allExcluded]),
        after: sanitizeData(currentValue, [...allExcluded]),
      };
    }
  }

  return diff;
}
