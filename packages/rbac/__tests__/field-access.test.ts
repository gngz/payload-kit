import type { FieldAccess, FieldAccessArgs, PayloadRequest, TypeWithID } from "payload";
import { beforeEach, describe, expect, it } from "vitest";

import {
  allowAll,
  allowField,
  anyone,
  anyoneField,
  denyAll,
  denyField,
  fieldAnd,
  fieldNot,
  fieldOr,
  nobody,
  nobodyField,
  readOnlyField,
  requireFieldAuth,
  requireFieldCapability,
  requireFieldRole,
  systemOnlyField,
} from "../src";
import { createRbac } from "../src/plugin";
import { registerRbacConfig, resetRbacConfig } from "../src/registry";

function createMockFieldArguments(user?: unknown): FieldAccessArgs<TypeWithID, unknown> {
  return {
    req: {
      user: user ?? undefined,
    } as PayloadRequest,
    id: "doc-1",
    data: undefined,
    siblingData: {},
    doc: undefined,
  };
}

const isFieldRuleTrue = () => true;
const isFieldRuleFalse = () => false;
const isAsyncFieldRuleTrue = async () => true;
const isAsyncFieldRuleFalse = async () => false;

describe("RBAC: Field-Level Access Control", () => {
  beforeEach(() => {
    resetRbacConfig();
    registerRbacConfig({
      roles: {
        admin: { capabilities: ["*"] },
        operator: { capabilities: ["orders:*", "stock:manage"] },
        customer: { capabilities: ["orders:create"] },
      },
      superAdminRole: "admin",
    });
  });

  describe("requireFieldAuth", () => {
    const isAuthenticated = requireFieldAuth();

    it("grants access to authenticated users", () => {
      expect(isAuthenticated(createMockFieldArguments({ id: "user-1" }))).toBe(true);
    });

    it("denies access to unauthenticated requests", () => {
      expect(isAuthenticated(createMockFieldArguments())).toBe(false);
    });
  });

  describe("requireFieldRole", () => {
    it("grants access when user has matching role", () => {
      const hasAccess = requireFieldRole("admin");
      expect(hasAccess(createMockFieldArguments({ role: "admin" }))).toBe(true);
      expect(hasAccess(createMockFieldArguments({ role: "operator" }))).toBe(false);
      expect(hasAccess(createMockFieldArguments())).toBe(false);
    });

    it("supports role array checking", () => {
      const hasAccess = requireFieldRole(["admin", "operator"]);
      expect(hasAccess(createMockFieldArguments({ role: "operator" }))).toBe(true);
      expect(hasAccess(createMockFieldArguments({ role: "customer" }))).toBe(false);
    });
  });

  describe("requireFieldCapability", () => {
    it("grants access when user possesses target capability", () => {
      const hasAccess = requireFieldCapability("stock:manage");
      expect(hasAccess(createMockFieldArguments({ role: "operator" }))).toBe(true);
      expect(hasAccess(createMockFieldArguments({ role: "admin" }))).toBe(true);
      expect(hasAccess(createMockFieldArguments({ role: "customer" }))).toBe(false);
      expect(hasAccess(createMockFieldArguments())).toBe(false);
    });

    it("evaluates mode: 'all' across multiple capabilities", () => {
      const hasAllAccess = requireFieldCapability(["orders:update", "stock:manage"], {
        mode: "all",
      });
      expect(hasAllAccess(createMockFieldArguments({ role: "operator" }))).toBe(true);
      expect(hasAllAccess(createMockFieldArguments({ role: "customer" }))).toBe(false);
    });
  });

  describe("fieldOr combinator", () => {
    it("returns false if no rules are provided", async () => {
      const hasCombinedAccess = fieldOr();
      expect(await hasCombinedAccess(createMockFieldArguments())).toBe(false);
    });

    it("returns true if any rule resolves to true", async () => {
      const hasCombinedAccess = fieldOr(isFieldRuleFalse, isFieldRuleTrue);
      expect(await hasCombinedAccess(createMockFieldArguments())).toBe(true);
    });

    it("returns false if all rules resolve to false", async () => {
      const hasCombinedAccess = fieldOr(isFieldRuleFalse, isFieldRuleFalse);
      expect(await hasCombinedAccess(createMockFieldArguments())).toBe(false);
    });

    it("supports asynchronous field rules", async () => {
      const hasCombinedAccess = fieldOr(isAsyncFieldRuleFalse, isAsyncFieldRuleTrue);
      expect(await hasCombinedAccess(createMockFieldArguments())).toBe(true);
    });
  });

  describe("fieldAnd combinator", () => {
    it("fails closed (returns false) if no rules are provided", async () => {
      const hasCombinedAccess = fieldAnd();
      expect(await hasCombinedAccess(createMockFieldArguments())).toBe(false);
    });

    it("returns false if any rule resolves to false", async () => {
      const hasCombinedAccess = fieldAnd(isFieldRuleTrue, isFieldRuleFalse);
      expect(await hasCombinedAccess(createMockFieldArguments())).toBe(false);
    });

    it("returns true if all rules resolve to true", async () => {
      const hasCombinedAccess = fieldAnd(isFieldRuleTrue, isFieldRuleTrue);
      expect(await hasCombinedAccess(createMockFieldArguments())).toBe(true);
    });

    it("supports asynchronous field rules", async () => {
      const hasCombinedAccess = fieldAnd(isAsyncFieldRuleTrue, isAsyncFieldRuleTrue);
      expect(await hasCombinedAccess(createMockFieldArguments())).toBe(true);
    });
  });

  describe("fieldNot combinator", () => {
    it("inverts boolean true to false", async () => {
      const isInvertedAccess = fieldNot(isFieldRuleTrue);
      expect(await isInvertedAccess(createMockFieldArguments())).toBe(false);
    });

    it("inverts boolean false to true", async () => {
      const isInvertedAccess = fieldNot(isFieldRuleFalse);
      expect(await isInvertedAccess(createMockFieldArguments())).toBe(true);
    });
  });

  describe("createRbac field helpers", () => {
    it("provides bound field access guards", () => {
      const rbac = createRbac({
        roles: {
          admin: { capabilities: ["*"] },
          manager: { capabilities: ["users:manage_roles"] },
        },
        superAdminRole: "admin",
      });

      const hasAccess = rbac.requireFieldCapability("users:manage_roles");
      expect(hasAccess(createMockFieldArguments({ role: "manager" }))).toBe(true);
      expect(hasAccess(createMockFieldArguments({ role: "admin" }))).toBe(true);
      expect(hasAccess(createMockFieldArguments({ role: "other" }))).toBe(false);
    });
  });

  describe("Declarative access constants and field presets", () => {
    it("nobody and denyAll always deny collection-level access", () => {
      const mockArguments = createMockFieldArguments({ role: "admin" });
      expect(nobody(mockArguments as never)).toBe(false);
      expect(denyAll(mockArguments as never)).toBe(false);
    });

    it("anyone and allowAll always permit collection-level access", () => {
      const mockArguments = createMockFieldArguments();
      expect(anyone(mockArguments as never)).toBe(true);
      expect(allowAll(mockArguments as never)).toBe(true);
    });

    it("nobodyField and denyField always deny field-level access", () => {
      const mockArguments = createMockFieldArguments({ role: "admin" });
      expect(nobodyField(mockArguments)).toBe(false);
      expect(denyField(mockArguments)).toBe(false);
    });

    it("anyoneField and allowField always permit field-level access", () => {
      const mockArguments = createMockFieldArguments();
      expect(anyoneField(mockArguments)).toBe(true);
      expect(allowField(mockArguments)).toBe(true);
    });

    it("readOnlyField returns rules blocking create and update operations", () => {
      const rules = readOnlyField();
      const mockArguments = createMockFieldArguments({ role: "admin" });
      expect(rules.create(mockArguments)).toBe(false);
      expect(rules.update(mockArguments)).toBe(false);
    });

    it("systemOnlyField returns rules blocking create, read, and update operations", () => {
      const rules = systemOnlyField();
      const mockArguments = createMockFieldArguments({ role: "admin" });
      expect(rules.create(mockArguments)).toBe(false);
      expect(rules.read(mockArguments)).toBe(false);
      expect(rules.update(mockArguments)).toBe(false);
    });

    it("enforces strict booleans in fieldOr, fieldAnd, and fieldNot (SEC-08)", async () => {
      const mockArguments = createMockFieldArguments({ role: "editor" });
      const whereLikeRule = (() => ({ owner: { equals: "1" } })) as unknown as FieldAccess;
      const undefinedRule = (() => {}) as unknown as FieldAccess;

      expect(await fieldOr(whereLikeRule)(mockArguments)).toBe(false);
      expect(await fieldAnd(whereLikeRule)(mockArguments)).toBe(false);
      await expect(fieldNot(undefinedRule)(mockArguments)).rejects.toThrow(TypeError);
      await expect(fieldNot(whereLikeRule)(mockArguments)).rejects.toThrow(TypeError);
    });
  });
});
