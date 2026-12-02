/**
Checks whether a value is a non-null, non-array plain/object record.
*/
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
Checks whether a value is a string containing at least one non-whitespace character.
*/
export function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
Checks whether a value is strictly a boolean (`true` or `false`).
*/
export function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

/**
Checks whether a value is a finite number (excludes `NaN`, `Infinity`, and `-Infinity`).
*/
export function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
Checks whether a value is a strictly positive safe integer (`>= 1`).
*/
export function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

/**
Checks whether a value is a valid Payload document identifier (non-empty string or finite number,
including numeric `0`).
*/
export function isIdValue(value: unknown): value is string | number {
  return (typeof value === "string" && value.length > 0) || isFiniteNumber(value);
}

/**
Reads an own property from a record safely without traversing the prototype chain.
*/
export function getOwnProperty(record: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

/**
Reads an own string property from a record safely without traversing the prototype chain.
*/
export function getOwnString(record: Record<string, unknown>, key: string): string | undefined {
  const value = getOwnProperty(record, key);
  return typeof value === "string" ? value : undefined;
}

/**
Reads an own non-empty string property (containing at least one non-whitespace character)
from a record safely without traversing the prototype chain.
*/
export function getOwnNonEmptyString(
  record: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = getOwnProperty(record, key);
  return isNonEmptyString(value) ? value : undefined;
}

/**
Reads an own array property from a record and extracts its trimmed, non-empty string items.
Returns `undefined` if the own property does not exist or is not an array.
*/
export function getOwnStringArray(
  record: Record<string, unknown>,
  key: string,
): string[] | undefined {
  const value = getOwnProperty(record, key);
  if (!Array.isArray(value)) {
    return undefined;
  }

  const items: string[] = [];
  for (const entry of value) {
    if (isNonEmptyString(entry)) {
      items.push(entry.trim());
    }
  }
  return items;
}
