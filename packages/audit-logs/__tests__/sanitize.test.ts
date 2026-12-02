import { describe, expect, it } from "vitest";

import { DEFAULT_SENSITIVE_FIELDS, sanitizeData, sanitizeSnapshot } from "../src/utils/sanitize";

describe("sanitizeData", () => {
  it("should return primitives, null, and undefined unchanged", () => {
    expect(sanitizeData(null)).toBeNull();
    expect(sanitizeData()).toBeUndefined();
    expect(sanitizeData("hello")).toBe("hello");
    expect(sanitizeData(123)).toBe(123);
    expect(sanitizeData(true)).toBe(true);
  });

  it("should convert Date objects to ISO strings", () => {
    const date = new Date("2026-11-08T00:00:00.000Z");
    expect(sanitizeData(date)).toBe("2026-11-08T00:00:00.000Z");
  });

  it("should remove default sensitive fields from objects", () => {
    const payload = {
      id: "123",
      email: "test@example.com",
      password: "super-secret-password",
      salt: "random-salt",
      hash: "hashed-pass",
      totpSecret: "secret-key",
      apiKey: "key-123",
      sessions: [{ id: "sid-1", createdAt: "2026-11-11T00:00:00.000Z" }],
      accessToken: "atk-1",
      refreshToken: "rtk-1",
      idToken: "idk-1",
      clientSecret: "csec-1",
    };

    const sanitized = sanitizeData(payload) as Record<string, unknown>;

    expect(sanitized.id).toBe("123");
    expect(sanitized.email).toBe("test@example.com");
    for (const field of DEFAULT_SENSITIVE_FIELDS) {
      expect(sanitized).not.toHaveProperty(field);
    }
  });

  it("should sanitize nested objects and arrays recursively", () => {
    const data = {
      users: [
        {
          name: "Alice",
          password: "pw1",
        },
        {
          name: "Bob",
          details: {
            apiKey: "key2",
            city: "Lisbon",
          },
        },
      ],
    };

    const sanitized = sanitizeData(data) as {
      users: Array<{
        name: string;
        password?: string;
        details?: { apiKey?: string; city: string };
      }>;
    };

    expect(sanitized.users[0].name).toBe("Alice");
    expect(sanitized.users[0].password).toBeUndefined();
    expect(sanitized.users[1].name).toBe("Bob");
    expect(sanitized.users[1].details?.city).toBe("Lisbon");
    expect(sanitized.users[1].details?.apiKey).toBeUndefined();
  });

  it("should support custom excluded fields", () => {
    const data = {
      name: "Secret Project",
      budget: 10_000,
      clientNotes: "Confidential",
    };

    const sanitized = sanitizeData(data, ["budget", "clientNotes"]) as Record<string, unknown>;

    expect(sanitized.name).toBe("Secret Project");
    expect(sanitized.budget).toBeUndefined();
    expect(sanitized.clientNotes).toBeUndefined();
  });

  it("should redact apiKeyIndex, snake_case secrets, and case-insensitive sensitive keys", () => {
    const payload = {
      id: "123",
      apiKeyIndex: "hmac-index-1",
      API_KEY: "key-upper",
      ClientSecret: "mixed-case-secret",
      webhook_secret: "whsec_123",
      privateKey: "-----BEGIN PRIVATE KEY-----",
      safeField: "visible",
    };

    const sanitized = sanitizeData(payload) as Record<string, unknown>;
    expect(sanitized).toEqual({ id: "123", safeField: "visible" });
  });

  it("should handle circular references without throwing and preserve shared objects", () => {
    const shared = { label: "ok", password: "hidden" };
    const circular: Record<string, unknown> = {
      first: shared,
      second: shared,
    };
    circular.self = circular;

    const sanitized = sanitizeData(circular) as Record<string, unknown>;

    expect(sanitized.first).toEqual({ label: "ok" });
    expect(sanitized.second).toEqual({ label: "ok" });
    expect(sanitized.self).toBe("[Circular]");
  });

  it("caps nesting depth, binary buffers, diamond DAG traversal, and prototype keys (SEC-13)", () => {
    // 1. Deeply nested object stops at MAX_SANITIZE_DEPTH without stack overflow
    let deep: Record<string, unknown> = { leaf: "ok" };
    for (let index = 0; index < 100; index += 1) {
      deep = { nested: deep };
    }
    const sanitizedDeep = sanitizeData(deep) as Record<string, unknown>;
    expect(JSON.stringify(sanitizedDeep)).toContain("[MaxDepth]");

    // 2. Binary views are collapsed to "[Binary]" instead of byte-by-byte expansion
    const sanitizedBinary = sanitizeData({
      buf: Buffer.from("secret-bytes"),
      u8: new Uint8Array([1, 2, 3]),
      ab: new ArrayBuffer(4),
    }) as Record<string, unknown>;
    expect(sanitizedBinary).toEqual({
      buf: "[Binary]",
      u8: "[Binary]",
      ab: "[Binary]",
    });

    // 3. Diamond DAG of depth 25 (would be 2^25 = 33M visits without node budget) finishes quickly
    let dag: Record<string, unknown> = { v: 1 };
    for (let index = 0; index < 25; index += 1) {
      dag = { left: dag, right: dag };
    }
    const sanitizedDag = sanitizeData(dag);
    expect(JSON.stringify(sanitizedDag)).toContain("[Truncated]");

    // 4. Prototype keys are stripped without mutating Object.prototype or output's prototype
    const protoPayload = JSON.parse('{"__proto__":{"polluted":true},"safe":"ok"}') as Record<
      string,
      unknown
    >;
    const sanitizedProto = sanitizeData(protoPayload) as Record<string, unknown>;
    expect(sanitizedProto).toEqual({ safe: "ok" });
    expect(Object.getPrototypeOf(sanitizedProto)).toBe(Object.prototype);
    expect((sanitizedProto as { polluted?: boolean }).polluted).toBeUndefined();

    // 5. sanitizeSnapshot ignores forbidden prototype keys even if listed in includeFields
    const sanitizedSnapshot = sanitizeSnapshot(protoPayload, DEFAULT_SENSITIVE_FIELDS, [
      "__proto__",
      "safe",
    ]) as Record<string, unknown>;
    expect(sanitizedSnapshot).toEqual({ safe: "ok" });
    expect(Object.getPrototypeOf(sanitizedSnapshot)).toBe(Object.prototype);
    expect((sanitizedSnapshot as { polluted?: boolean }).polluted).toBeUndefined();
  });
});
