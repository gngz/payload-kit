import { describe, expect, it } from "vitest";

import { hasControlChars, sanitizeHeaderValue, stripControlChars } from "../src/sanitize";

const DEL_CHAR = "\u{7F}";

describe("sanitize helpers", () => {
  describe("hasControlChars", () => {
    it("returns false for normal printable strings", () => {
      expect(hasControlChars("/admin/collections/posts?page=1")).toBe(false);
      expect(hasControlChars("Mozilla/5.0 (Macintosh; Intel Mac OS X)")).toBe(false);
    });

    it("detects CR, LF, NUL, and DEL control characters", () => {
      expect(hasControlChars("line1\r\nline2")).toBe(true);
      expect(hasControlChars("abc\0def")).toBe(true);
      expect(hasControlChars(`abc${DEL_CHAR}def`)).toBe(true);
    });
  });

  describe("stripControlChars", () => {
    it("removes all C0 and DEL control characters", () => {
      expect(stripControlChars(`Mozilla/5.0\r\nX-Injected: true\0${DEL_CHAR}`)).toBe(
        "Mozilla/5.0X-Injected: true",
      );
    });
  });

  describe("sanitizeHeaderValue", () => {
    it("returns undefined for non-string or blank values", () => {
      expect(sanitizeHeaderValue(undefined)).toBeUndefined();
      expect(sanitizeHeaderValue(null)).toBeUndefined();
      expect(sanitizeHeaderValue("   \r\n\t  ")).toBeUndefined();
    });

    it("strips control characters and trims surrounding whitespace", () => {
      expect(sanitizeHeaderValue("  Mozilla/5.0\r\nFake  ")).toBe("Mozilla/5.0Fake");
    });

    it("truncates values exceeding maxLength", () => {
      const longValue = "a".repeat(600);
      expect(sanitizeHeaderValue(longValue)?.length).toBe(512);
      expect(sanitizeHeaderValue("abcdef", 4)).toBe("abcd");
    });
  });
});
