import type { Payload, PayloadRequest } from "payload";
import { describe, expect, it } from "vitest";

import { getNestedProperty, resolveUserRoleData } from "../src/lib/role-resolver";
import type { OidcUserClaims } from "../src/types";

describe("Universal Role Resolver", () => {
  const dummyPayload = {} as Payload;
  const dummyRequest = {} as PayloadRequest;

  describe("getNestedProperty", () => {
    it("should access top-level and nested properties correctly", () => {
      const claims = {
        sub: "user-123",
        realm_access: {
          roles: ["admin", "editor"],
        },
      };

      expect(getNestedProperty(claims, "sub")).toBe("user-123");
      expect(getNestedProperty(claims, "realm_access.roles")).toEqual(["admin", "editor"]);
      expect(getNestedProperty(claims, "nonexistent.key")).toBeUndefined();
    });

    it("should block prototype pollution traversal keys", () => {
      const claims = { sub: "user-123" };
      expect(getNestedProperty(claims, "__proto__.polluted")).toBeUndefined();
      expect(getNestedProperty(claims, "constructor.name")).toBeUndefined();
      expect(getNestedProperty(claims, "prototype")).toBeUndefined();
    });
  });

  describe("resolveUserRoleData", () => {
    it("should prioritize custom resolveUserRoles function if provided", async () => {
      const claims: OidcUserClaims = {
        sub: "user-abc",
        groups: ["custom-group"],
      };

      const result = await resolveUserRoleData({
        claims,
        existingUser: undefined,
        roleMapping: {
          resolveUserRoles: async ({ claims: c }) => ({
            role: "super-admin",
            customCapability: c.sub,
          }),
        },
        payload: dummyPayload,
        req: dummyRequest,
      });

      expect(result).toEqual({
        role: "super-admin",
        customCapability: "user-abc",
      });
    });

    it("should map single scalar role based on group membership", async () => {
      const claims: OidcUserClaims = {
        sub: "user-1",
        groups: ["sso-admins", "other-group"],
      };

      const result = await resolveUserRoleData({
        claims,
        existingUser: undefined,
        roleMapping: {
          claim: "groups",
          userField: "role",
          defaultRole: "operator",
          map: {
            "sso-admins": "admin",
          },
        },
        payload: dummyPayload,
        req: dummyRequest,
      });

      expect(result).toEqual({ role: "admin" });
    });

    it("should fall back to defaultRole if explicitly configured and no group matches", async () => {
      const claims: OidcUserClaims = {
        sub: "user-2",
        groups: ["unmapped-group"],
      };

      const result = await resolveUserRoleData({
        claims,
        existingUser: undefined,
        roleMapping: {
          claim: "groups",
          userField: "role",
          defaultRole: "guest",
          map: {
            "sso-admins": "admin",
          },
        },
        payload: dummyPayload,
        req: dummyRequest,
      });

      expect(result).toEqual({ role: "guest" });
    });

    it("should fail closed (return undefined) for new users when no group matches and no defaultRole is set", async () => {
      const claims: OidcUserClaims = {
        sub: "user-unmapped",
        groups: ["random-group", "toString", "constructor"],
      };

      const result = await resolveUserRoleData({
        claims,
        existingUser: undefined,
        roleMapping: {
          claim: "groups",
          userField: "role",
          map: {
            "sso-admins": "admin",
          },
        },
        payload: dummyPayload,
        req: dummyRequest,
      });

      expect(result).toBeUndefined();
    });

    it("should preserve existing user role if no groups match and user already has a role", async () => {
      const claims: OidcUserClaims = {
        sub: "user-3",
        groups: [],
      };

      const existingUser = {
        id: "123",
        role: "existing-custom-role",
      };

      const result = await resolveUserRoleData({
        claims,
        existingUser,
        roleMapping: {
          claim: "groups",
          userField: "role",
          defaultRole: "guest",
        },
        payload: dummyPayload,
        req: dummyRequest,
      });

      expect(result).toEqual({ role: "existing-custom-role" });
    });

    it("should downgrade existing user to defaultRole when map is configured and user is removed from all mapped groups", async () => {
      const claims: OidcUserClaims = {
        sub: "ex-admin",
        groups: ["unmapped-group"],
      };

      const existingUser = {
        id: "456",
        role: "admin",
      };

      const result = await resolveUserRoleData({
        claims,
        existingUser,
        roleMapping: {
          claim: "groups",
          userField: "role",
          defaultRole: "viewer",
          map: {
            "sso-admins": "admin",
          },
        },
        payload: dummyPayload,
        req: dummyRequest,
      });

      expect(result).toEqual({ role: "viewer" });
    });

    it("should fail closed (return undefined) for existing users when map is configured without defaultRole and user is removed from all mapped groups", async () => {
      const claims: OidcUserClaims = {
        sub: "revoked-admin",
        groups: ["unmapped-group"],
      };

      const existingUser = {
        id: "789",
        role: "admin",
      };

      const result = await resolveUserRoleData({
        claims,
        existingUser,
        roleMapping: {
          claim: "groups",
          userField: "role",
          map: {
            "sso-admins": "admin",
          },
        },
        payload: dummyPayload,
        req: dummyRequest,
      });

      expect(result).toBeUndefined();
    });

    it("should support array role fields (e.g. roles: string[])", async () => {
      const claims: OidcUserClaims = {
        sub: "user-4",
        groups: ["group-a", "group-b"],
      };

      const result = await resolveUserRoleData({
        claims,
        existingUser: undefined,
        roleMapping: {
          claim: "groups",
          userField: "roles",
          defaultRole: "viewer",
          map: {
            "group-a": "role-a",
            "group-b": "role-b",
          },
        },
        payload: dummyPayload,
        req: dummyRequest,
      });

      expect(result).toEqual({ roles: ["role-a", "role-b"] });
    });
  });
});
