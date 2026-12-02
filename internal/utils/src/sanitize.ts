// eslint-disable-next-line no-control-regex -- Intentionally detects ASCII control characters (C0 + DEL).
const CONTROL_CHARS_TEST_REGEX = /[\u{0000}-\u{001F}\u{007F}]/u;

// eslint-disable-next-line no-control-regex -- Intentionally strips ASCII control characters (C0 + DEL).
const CONTROL_CHARS_STRIP_REGEX = /[\u{0000}-\u{001F}\u{007F}]+/gu;

/**
Returns `true` when the string contains ASCII control characters (`0x00`–`0x1F` or `0x7F`).

Browser-safe helper (zero Node-only imports).

@param value - Candidate string to inspect.
@returns `true` if any ASCII control character is present.
*/
export function hasControlChars(value: string): boolean {
  return CONTROL_CHARS_TEST_REGEX.test(value);
}

/**
Removes all ASCII control characters (`0x00`–`0x1F` and `0x7F`) from a string.

Browser-safe helper (zero Node-only imports).

@param value - Raw input string.
@returns The string with control characters removed.
*/
export function stripControlChars(value: string): string {
  return value.replaceAll(CONTROL_CHARS_STRIP_REGEX, "");
}

/**
Sanitizes a single-line HTTP header value (such as `User-Agent`) by stripping ASCII control
characters, trimming surrounding whitespace, and capping its length.

Browser-safe helper (zero Node-only imports).

@param value - Raw header value.
@param maxLength - Maximum allowed length after sanitization (defaults to `512`).
@returns Sanitized non-empty string, or `undefined` when blank or non-string.
*/
export function sanitizeHeaderValue(value: unknown, maxLength = 512): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const sanitized = stripControlChars(value).trim();
  if (sanitized.length === 0) {
    return undefined;
  }

  return sanitized.length > maxLength ? sanitized.slice(0, maxLength) : sanitized;
}
