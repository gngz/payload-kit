import { describe, expect, it } from "vitest";

import { calculateDiff, resolveUpdateAuditDiff } from "../src/utils/diff";

describe("calculateDiff", () => {
  it("should return an empty diff when both documents are identical", () => {
    const previous = { name: "Spool 1", weightTotal: 1000 };
    const current = { name: "Spool 1", weightTotal: 1000 };

    const diff = calculateDiff(previous, current);
    expect(diff).toEqual({});
  });

  it("should detect modified fields with before and after states", () => {
    const previous = { status: "active", weightTotal: 1000 };
    const current = { status: "inactive", weightTotal: 850 };

    const diff = calculateDiff(previous, current);

    expect(diff).toEqual({
      status: { before: "active", after: "inactive" },
      weightTotal: { before: 1000, after: 850 },
    });
  });

  it("should ignore internal fields (id, _id, __v, createdAt, updatedAt)", () => {
    const previous = {
      id: "abc",
      _id: "mongo-id",
      __v: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      status: "pending",
    };
    const current = {
      id: "abc",
      _id: "mongo-id",
      __v: 2,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
      status: "completed",
    };

    const diff = calculateDiff(previous, current);

    expect(diff).toEqual({
      status: { before: "pending", after: "completed" },
    });
    expect(diff.updatedAt).toBeUndefined();
    expect(diff.__v).toBeUndefined();
  });

  it("should ignore sensitive fields by default", () => {
    const previous = { email: "admin@example.com", password: "old-password" };
    const current = { email: "admin@example.com", password: "new-password" };

    const diff = calculateDiff(previous, current);

    expect(diff).toEqual({});
  });

  it("should respect custom excludeFields", () => {
    const previous = { title: "Spool", internalNotes: "Note 1" };
    const current = { title: "Spool Updated", internalNotes: "Note 2" };

    const diff = calculateDiff(previous, current, { excludeFields: ["internalNotes"] });

    expect(diff).toEqual({
      title: { before: "Spool", after: "Spool Updated" },
    });
  });

  it("should respect includeFields allowlist", () => {
    const previous = { title: "Spool A", color: "Red", price: 20 };
    const current = { title: "Spool B", color: "Blue", price: 25 };

    const diff = calculateDiff(previous, current, { includeFields: ["price"] });

    expect(diff).toEqual({
      price: { before: 20, after: 25 },
    });
    expect(diff.title).toBeUndefined();
    expect(diff.color).toBeUndefined();
  });

  it("should not emit a diff when only nested redacted sensitive fields change", () => {
    const previous = {
      integration: { name: "Stripe", clientSecret: "sk_live_old", apiKeyIndex: "idx_1" },
    };
    const current = {
      integration: { name: "Stripe", clientSecret: "sk_live_new", apiKeyIndex: "idx_2" },
    };

    expect(calculateDiff(previous, current)).toEqual({});
  });

  it("should correctly handle Date equality", () => {
    const d1 = new Date("2026-01-01T10:00:00.000Z");
    const d2 = new Date("2026-01-01T10:00:00.000Z");
    const d3 = new Date("2026-01-01T12:00:00.000Z");

    expect(calculateDiff({ scheduledAt: d1 }, { scheduledAt: d2 })).toEqual({});
    expect(calculateDiff({ scheduledAt: d1 }, { scheduledAt: d3 })).toEqual({
      scheduledAt: {
        before: "2026-01-01T10:00:00.000Z",
        after: "2026-01-01T12:00:00.000Z",
      },
    });
  });

  it("should ignore object key insertion order differences", () => {
    const previous = { meta: { a: 1, b: 2 } };
    const current = { meta: { b: 2, a: 1 } };

    expect(calculateDiff(previous, current)).toEqual({});
  });

  it("strips forbidden prototype keys (__proto__, constructor, prototype) safely (SEC-13)", () => {
    const previous = JSON.parse(
      '{"__proto__":{"a":1},"constructor":{"b":1},"prototype":{"c":1}}',
    ) as Record<string, unknown>;
    const current = JSON.parse(
      '{"__proto__":{"a":2},"constructor":{"b":2},"prototype":{"c":2}}',
    ) as Record<string, unknown>;

    const diff = calculateDiff(previous, current);

    expect(Object.getPrototypeOf(diff)).toBe(Object.prototype);
    expect(Object.keys(diff)).toEqual([]);
  });
});

describe("resolveUpdateAuditDiff", () => {
  it("records [REDACTED] for custom excludeFields when only excluded fields change (SEC-22)", () => {
    const previous = { title: "Order", stripeSecret: "sk_old", updatedAt: "2026-01-01" };
    const current = { title: "Order", stripeSecret: "sk_new", updatedAt: "2026-01-02" };

    const diff = resolveUpdateAuditDiff(previous, current, {
      excludeFields: ["stripeSecret"],
    });

    expect(diff).toEqual({
      stripeSecret: { before: "[REDACTED]", after: "[REDACTED]" },
    });
  });

  it("respects includeFields allowlist when checking redacted sensitive fields", () => {
    const previous = { title: "Order", password: "old" };
    const current = { title: "Order", password: "new" };

    expect(
      resolveUpdateAuditDiff(previous, current, {
        includeFields: ["title"],
      }),
    ).toBeNull();

    expect(
      resolveUpdateAuditDiff(previous, current, {
        includeFields: ["title", "password"],
      }),
    ).toEqual({
      password: { before: "[REDACTED]", after: "[REDACTED]" },
    });
  });
});
