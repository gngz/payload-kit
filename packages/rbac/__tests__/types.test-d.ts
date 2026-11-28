import type { Plugin } from "payload";
import { describe, expectTypeOf, it } from "vitest";

import {
  and,
  createRbac,
  fieldAnd,
  fieldNot,
  fieldOr,
  not,
  or,
  rbacPlugin,
  requireCapability,
  requireFieldCapability,
  requireRole,
} from "../src";
import type { RbacAccess, RbacFieldAccess } from "../src";

describe("@payload-kit/rbac types", () => {
  it("returns a Payload Plugin from rbacPlugin", () => {
    const plugin = rbacPlugin({
      roles: {
        admin: { capabilities: ["*"] },
        editor: { capabilities: ["posts:read", "posts:update"] },
      },
      defaultRole: "editor",
      superAdminRole: "admin",
    });

    expectTypeOf(plugin).toEqualTypeOf<Plugin>();
  });

  it("infers role and capability unions in createRbac", () => {
    const rbac = createRbac({
      roles: {
        admin: { capabilities: ["*"] },
        editor: { capabilities: ["posts:read", "posts:write"] },
      },
      defaultRole: "editor",
    });

    expectTypeOf(rbac.plugin()).toEqualTypeOf<Plugin>();
    expectTypeOf(rbac.hasRole).returns.toEqualTypeOf<boolean>();
    expectTypeOf(rbac.hasCapability).returns.toEqualTypeOf<boolean>();
    expectTypeOf(rbac.requireRole("admin")).toEqualTypeOf<RbacAccess>();
    expectTypeOf(rbac.requireCapability("posts:write")).toEqualTypeOf<RbacAccess>();
    expectTypeOf(rbac.requireFieldRole("admin")).toEqualTypeOf<RbacFieldAccess>();
  });

  it("types collection and field guards and combinators consistently", () => {
    const notGuest = not(requireRole("guest"));
    const collectionGuard = and(
      requireRole("admin"),
      or(requireCapability("posts:read"), notGuest),
    );

    const cannotDelete = fieldNot(requireFieldCapability("posts:delete"));
    const fieldGuard = fieldAnd(requireFieldCapability("posts:write"), fieldOr(cannotDelete));

    expectTypeOf(collectionGuard).toEqualTypeOf<RbacAccess>();
    expectTypeOf(fieldGuard).toEqualTypeOf<RbacFieldAccess>();
  });

  it("rejects invalid defaultRole outside declared role keys", () => {
    rbacPlugin({
      roles: {
        admin: { capabilities: ["*"] },
      },
      // @ts-expect-error -- "unknown" is not a declared role key
      defaultRole: "unknown",
    });
  });
});
