import type { AccessArgs, PayloadRequest } from "payload";
import { beforeEach, describe, expect, it } from "vitest";

import { and, not, or } from "../src/access/combinators";
import { requireAuth, requireCapability, requireRole } from "../src/access/guards";
import { registerRbacConfig, resetRbacConfig } from "../src/registry";

function createMockArguments(user?: unknown): AccessArgs {
  return {
    req: {
      user,
    } as PayloadRequest,
    data: undefined,
    id: undefined,
  };
}

const isAlwaysTrueRule = () => true;
const isAlwaysFalseRule = () => false;
const isAsyncRuleTrue = async () => true;
const isAsyncRuleFalse = async () => false;
const ruleWhereEmail = () => ({ "customer.email": { equals: "test@example.com" } });
const ruleWherePublished = () => ({ status: { equals: "published" } });
const ruleWhereAuthor = () => ({ author: { equals: "123" } });
const ruleWhereActive = () => ({ active: { equals: true } });
const ruleWhereTenant = () => ({ tenantId: { equals: "abc" } });
const ruleWhereId = () => ({ id: { equals: "1" } });

describe("RBAC: Combinators & Access Guards", () => {
  beforeEach(() => {
    resetRbacConfig();
    registerRbacConfig({
      roles: {
        admin: { capabilities: ["*"] },
        operator: { capabilities: ["orders:*"] },
        customer: { capabilities: ["orders:create"] },
      },
      superAdminRole: "admin",
    });
  });

  describe("or combinator", () => {
    it("returns false if no rules are provided", async () => {
      const combined = or();
      const result = await combined(createMockArguments(null));
      expect(result).toBe(false);
    });

    it("returns true if any boolean rule returns true", async () => {
      const combined = or(isAlwaysFalseRule, isAlwaysTrueRule);
      expect(await combined(createMockArguments(null))).toBe(true);
    });

    it("returns false if all boolean rules return false", async () => {
      const combined = or(isAlwaysFalseRule, isAlwaysFalseRule);
      expect(await combined(createMockArguments(null))).toBe(false);
    });

    it("returns the single Where condition when only one rule produces a constraint", async () => {
      const combined = or(isAlwaysFalseRule, ruleWhereEmail);
      expect(await combined(createMockArguments(null))).toEqual({
        "customer.email": { equals: "test@example.com" },
      });
    });

    it("combines multiple Where conditions using { or: [...] }", async () => {
      const combined = or(ruleWherePublished, ruleWhereAuthor);
      expect(await combined(createMockArguments(null))).toEqual({
        or: [{ status: { equals: "published" } }, { author: { equals: "123" } }],
      });
    });

    it("prioritizes unrestricted true over Where constraints", async () => {
      const combined = or(isAlwaysTrueRule, ruleWhereAuthor);
      expect(await combined(createMockArguments(null))).toBe(true);
    });

    it("supports asynchronous access rules", async () => {
      const combined = or(isAsyncRuleFalse, isAsyncRuleTrue);
      expect(await combined(createMockArguments(null))).toBe(true);
    });
  });

  describe("and combinator", () => {
    it("fails closed (returns false) if no rules are provided", async () => {
      const combined = and();
      expect(await combined(createMockArguments(null))).toBe(false);
    });

    it("fails closed if a rule returns undefined or null", async () => {
      const returnsUndefined = (() => {}) as unknown as typeof isAlwaysTrueRule;
      const returnsNull = (() => null) as unknown as typeof isAlwaysTrueRule;

      expect(await and(isAlwaysTrueRule, returnsUndefined)(createMockArguments(null))).toBe(false);
      expect(await and(isAlwaysTrueRule, returnsNull)(createMockArguments(null))).toBe(false);
    });

    it("returns false if any rule returns false", async () => {
      const combined = and(isAlwaysTrueRule, isAlwaysFalseRule);
      expect(await combined(createMockArguments(null))).toBe(false);
    });

    it("returns true if all rules return true without Where constraints", async () => {
      const combined = and(isAlwaysTrueRule, isAlwaysTrueRule);
      expect(await combined(createMockArguments(null))).toBe(true);
    });

    it("passes through a single Where constraint when all other rules are true", async () => {
      const combined = and(isAlwaysTrueRule, ruleWhereActive);
      expect(await combined(createMockArguments(null))).toEqual({
        active: { equals: true },
      });
    });

    it("combines multiple Where conditions using { and: [...] }", async () => {
      const combined = and(ruleWhereActive, ruleWhereTenant);
      expect(await combined(createMockArguments(null))).toEqual({
        and: [{ active: { equals: true } }, { tenantId: { equals: "abc" } }],
      });
    });

    it("immediately denies if a rule returns false even if other rules return Where", async () => {
      const combined = and(isAlwaysFalseRule, ruleWhereActive);
      expect(await combined(createMockArguments(null))).toBe(false);
    });
  });

  describe("not combinator", () => {
    it("inverts boolean true to false", async () => {
      const inverted = not(isAlwaysTrueRule);
      expect(await inverted(createMockArguments(null))).toBe(false);
    });

    it("inverts boolean false to true", async () => {
      const inverted = not(isAlwaysFalseRule);
      expect(await inverted(createMockArguments(null))).toBe(true);
    });

    it("throws a TypeError when passed a rule that returns a Where query", async () => {
      const inverted = not(ruleWhereId);
      await expect(inverted(createMockArguments(null))).rejects.toThrow(TypeError);
    });
  });

  describe("requireAuth", () => {
    const authGuard = requireAuth();

    it("returns true when user is authenticated", () => {
      const result = authGuard(createMockArguments({ id: "user-1" }));
      expect(result).toBe(true);
    });

    it("returns false when user is not authenticated", () => {
      const result = authGuard(createMockArguments(null));
      expect(result).toBe(false);
    });
  });

  describe("requireRole", () => {
    it("grants access when user has matching role", () => {
      const guard = requireRole("admin");
      expect(guard(createMockArguments({ role: "admin" }))).toBe(true);
      expect(guard(createMockArguments({ role: "customer" }))).toBe(false);
      expect(guard(createMockArguments(null))).toBe(false);
    });

    it("supports multiple roles array", () => {
      const guard = requireRole(["admin", "operator"]);
      expect(guard(createMockArguments({ role: "operator" }))).toBe(true);
      expect(guard(createMockArguments({ role: "customer" }))).toBe(false);
    });
  });

  describe("requireCapability", () => {
    it("grants access when user has required capability", () => {
      const guard = requireCapability("orders:create");
      expect(guard(createMockArguments({ role: "customer" }))).toBe(true);
      expect(guard(createMockArguments({ role: "operator" }))).toBe(true);
      expect(guard(createMockArguments({ role: "admin" }))).toBe(true);
      expect(guard(createMockArguments(null))).toBe(false);
    });

    it("supports mode: 'all' across multiple capabilities", () => {
      const guardAll = requireCapability(["orders:create", "orders:delete"], {
        mode: "all",
      });
      expect(guardAll(createMockArguments({ role: "operator" }))).toBe(true);
      expect(guardAll(createMockArguments({ role: "customer" }))).toBe(false);
    });
  });

  describe("short-circuit evaluation", () => {
    it("and() short-circuits on false so subsequent rules can safely assume req.user exists", async () => {
      let wasSecondRuleCalled = false;
      const rule = and(requireAuth(), ({ req: { user } }) => {
        wasSecondRuleCalled = true;
        return { owner: { equals: (user as { id: string }).id } };
      });

      expect(await rule(createMockArguments(null))).toBe(false);
      expect(wasSecondRuleCalled).toBe(false);
    });

    it("or() short-circuits on true without calling expensive fallback rules", async () => {
      let wasFallbackCalled = false;
      const rule = or(requireRole("admin"), () => {
        wasFallbackCalled = true;
        return { owner: { equals: "user-1" } };
      });

      expect(await rule(createMockArguments({ role: "admin" }))).toBe(true);
      expect(wasFallbackCalled).toBe(false);
    });
  });
});
