import { describe, expect, it } from "vitest";

import {
  getOwnNonEmptyString,
  getOwnProperty,
  getOwnString,
  getOwnStringArray,
  isBoolean,
  isFiniteNumber,
  isIdValue,
  isNonEmptyString,
  isPositiveInteger,
  isRecord,
} from "../src/guards";

describe("shared type guards", () => {
  it("isRecord accepts plain objects and rejects null, primitives, and arrays", () => {
    expect(isRecord({})).toBe(true);
    expect(isRecord({ a: 1 })).toBe(true);
    expect(isRecord(Object.create(null))).toBe(true);
    expect(isRecord(null)).toBe(false);
    expect(isRecord(undefined)).toBe(false);
    expect(isRecord([])).toBe(false);
    expect(isRecord("str")).toBe(false);
    expect(isRecord(42)).toBe(false);
  });

  it("isNonEmptyString requires non-whitespace string content", () => {
    expect(isNonEmptyString("admin")).toBe(true);
    expect(isNonEmptyString("  admin  ")).toBe(true);
    expect(isNonEmptyString("")).toBe(false);
    expect(isNonEmptyString(" ".repeat(3))).toBe(false);
    expect(isNonEmptyString(123)).toBe(false);
    expect(isNonEmptyString(null)).toBe(false);
  });

  it("isBoolean, isFiniteNumber, isPositiveInteger, and isIdValue validate strictly", () => {
    expect(isBoolean(true)).toBe(true);
    expect(isBoolean(false)).toBe(true);
    expect(isBoolean("true")).toBe(false);
    expect(isBoolean(1)).toBe(false);

    expect(isFiniteNumber(0)).toBe(true);
    expect(isFiniteNumber(-5.5)).toBe(true);
    expect(isFiniteNumber(NaN)).toBe(false);
    expect(isFiniteNumber(Infinity)).toBe(false);
    expect(isFiniteNumber("1")).toBe(false);

    expect(isPositiveInteger(1)).toBe(true);
    expect(isPositiveInteger(30)).toBe(true);
    expect(isPositiveInteger(0)).toBe(false);
    expect(isPositiveInteger(-1)).toBe(false);
    expect(isPositiveInteger(1.5)).toBe(false);
    expect(isPositiveInteger(Number.MAX_SAFE_INTEGER + 1)).toBe(false);

    expect(isIdValue("abc")).toBe(true);
    expect(isIdValue(0)).toBe(true);
    expect(isIdValue(42)).toBe(true);
    expect(isIdValue("")).toBe(false);
    expect(isIdValue(NaN)).toBe(false);
    expect(isIdValue(null)).toBe(false);
  });

  it("getOwnProperty, getOwnString, getOwnNonEmptyString, and getOwnStringArray ignore prototype keys", () => {
    const inherited = Object.create({
      role: "admin",
      roles: ["admin"],
      inheritedFlag: true,
    }) as Record<string, unknown>;
    inherited.email = "user@example.com";
    inherited.empty = " ".repeat(3);
    inherited.tags = [" editor ", "", "  ", 42, "reviewer"];

    expect(getOwnProperty(inherited, "toString")).toBeUndefined();
    expect(getOwnProperty(inherited, "inheritedFlag")).toBeUndefined();
    expect(getOwnProperty(inherited, "email")).toBe("user@example.com");

    expect(getOwnString(inherited, "role")).toBeUndefined();
    expect(getOwnString(inherited, "email")).toBe("user@example.com");
    expect(getOwnString(inherited, "empty")).toBe(" ".repeat(3));

    expect(getOwnNonEmptyString(inherited, "email")).toBe("user@example.com");
    expect(getOwnNonEmptyString(inherited, "empty")).toBeUndefined();

    expect(getOwnStringArray(inherited, "roles")).toBeUndefined();
    expect(getOwnStringArray(inherited, "tags")).toEqual(["editor", "reviewer"]);
    expect(getOwnStringArray(inherited, "email")).toBeUndefined();
  });
});
