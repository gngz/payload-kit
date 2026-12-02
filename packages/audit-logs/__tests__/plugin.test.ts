import type {
  CollectionConfig,
  Config,
  GlobalConfig,
  PayloadRequest,
  SanitizedCollectionConfig,
  SanitizedGlobalConfig,
  TypeWithID,
} from "payload";
import { describe, expect, it, vi } from "vitest";

import { createAuditLogsCollection } from "../src/collections/audit-logs";
import { createAuditAfterChangeHook } from "../src/hooks/after-change";
import { createAuditGlobalAfterChangeHook } from "../src/hooks/after-change-global";
import { createAuditAfterDeleteHook } from "../src/hooks/after-delete";
import { createAuditAfterLoginHook } from "../src/hooks/after-login";
import { auditPlugin } from "../src/plugin";

describe("payload-plugin-audit-logs", () => {
  const dummyCollection: CollectionConfig = {
    slug: "orders",
    fields: [{ name: "orderNumber", type: "text" }],
  };

  const usersCollection: CollectionConfig = {
    slug: "users",
    auth: true,
    fields: [{ name: "email", type: "email" }],
  };

  const dummyGlobal: GlobalConfig = {
    slug: "site-settings",
    fields: [{ name: "maintenanceMode", type: "checkbox" }],
  };

  describe("createAuditLogsCollection", () => {
    it("should configure strict immutable access control by default", () => {
      const collection = createAuditLogsCollection();

      expect(collection.slug).toBe("audit-logs");
      // Create is disabled from external API
      expect((collection.access?.create as () => boolean)()).toBe(false);
      // Update is disabled
      expect((collection.access?.update as () => boolean)()).toBe(false);
      // Delete is disabled by default
      expect((collection.access?.delete as () => boolean)()).toBe(false);
    });

    it("should not set an admin group by default, but allow custom group", () => {
      const defaultCollection = createAuditLogsCollection();
      expect(defaultCollection.admin?.group).toBeUndefined();

      const customCollection = createAuditLogsCollection({
        adminGroup: { en: "Security", pt: "Segurança" },
      });
      expect(customCollection.admin?.group).toEqual({ en: "Security", pt: "Segurança" });
    });

    it("should allow admin read access by default and reject admins from other auth collections", () => {
      const collection = createAuditLogsCollection();
      const canRead = collection.access?.read as (arguments_: {
        req: { user?: { role?: string; collection?: string } };
      }) => boolean;

      expect(canRead({ req: { user: { role: "admin", collection: "users" } } })).toBe(true);
      expect(canRead({ req: { user: { role: "admin" } } })).toBe(true);
      expect(canRead({ req: { user: { role: "admin", collection: "customers" } } })).toBe(false);
      expect(canRead({ req: { user: { role: "customer" } } })).toBe(false);
      expect(canRead({ req: {} })).toBe(false);
    });
  });

  describe("Plugin Config Transformation", () => {
    it("should return unchanged config if enabled is false", async () => {
      const initialConfig = {
        collections: [dummyCollection],
      } as unknown as Config;

      const plugin = auditPlugin({ enabled: false });
      const updatedConfig = await plugin(initialConfig);

      expect(updatedConfig.collections?.length).toBe(1);
      expect(updatedConfig.collections?.[0].slug).toBe("orders");
    });

    it("should inject audit-logs collection and hooks into monitored collections and globals", async () => {
      const initialConfig = {
        collections: [dummyCollection, usersCollection],
        globals: [dummyGlobal],
      } as unknown as Config;

      const plugin = auditPlugin({
        collections: {
          orders: { trackDiff: true },
        },
        globals: {
          "site-settings": { trackDiff: true },
        },
        trackAuth: true,
      });

      const updatedConfig = await plugin(initialConfig);

      // Should have orders, users, and audit-logs
      expect(updatedConfig.collections?.length).toBe(3);
      const auditCol = updatedConfig.collections?.find((c) => c.slug === "audit-logs");
      expect(auditCol).toBeDefined();

      const ordersCol = updatedConfig.collections?.find((c) => c.slug === "orders");
      expect(ordersCol?.hooks?.afterChange?.length).toBe(1);
      expect(ordersCol?.hooks?.afterDelete?.length).toBe(1);

      const usersCol = updatedConfig.collections?.find((c) => c.slug === "users");
      expect(usersCol?.hooks?.afterLogin?.length).toBe(1);
      expect(usersCol?.hooks?.afterLogout?.length).toBe(1);

      const siteSettingsGlobal = updatedConfig.globals?.find((g) => g.slug === "site-settings");
      expect(siteSettingsGlobal?.hooks?.afterChange?.length).toBe(1);
    });

    it("should monitor all collections when collections option is omitted", async () => {
      const initialConfig = {
        collections: [dummyCollection, usersCollection],
      } as unknown as Config;

      const plugin = auditPlugin();
      const updatedConfig = await plugin(initialConfig);

      const ordersCol = updatedConfig.collections?.find((c) => c.slug === "orders");
      expect(ordersCol?.hooks?.afterChange?.length).toBe(1);
      expect(ordersCol?.hooks?.afterDelete?.length).toBe(1);
    });
  });

  describe("Hook Execution Behavior", () => {
    it("should create an audit record on afterChange with correct diff", async () => {
      const createMock = vi.fn().mockResolvedValue({});
      const mockRequest = {
        user: { id: "admin-1", email: "admin@example.com", role: "admin" },
        headers: new Headers({ "x-real-ip": "127.0.0.1" }),
        payload: {
          create: createMock,
        },
      } as unknown as PayloadRequest;

      const hook = createAuditAfterChangeHook("orders", {
        collectionOptions: { trackDiff: true },
      });

      const previousDocument = { id: "100", status: "pending" };
      const newDocument = { id: "100", status: "completed" };

      await hook({
        collection: dummyCollection as unknown as SanitizedCollectionConfig,
        data: newDocument,
        doc: newDocument,
        previousDoc: previousDocument,
        operation: "update",
        req: mockRequest,
        context: {},
      });

      expect(createMock).toHaveBeenCalledTimes(1);
      const payloadArgument = createMock.mock.calls[0][0];

      expect(payloadArgument.collection).toBe("audit-logs");
      expect(payloadArgument.overrideAccess).toBe(true);
      expect(payloadArgument.data.action).toBe("update");
      expect(payloadArgument.data.collectionName).toBe("orders");
      expect(payloadArgument.data.documentId).toBe("100");
      expect(payloadArgument.data.userEmail).toBe("admin@example.com");
      expect(payloadArgument.data.changes).toEqual({
        status: { before: "pending", after: "completed" },
      });
      expect(payloadArgument.data.metadata.ip).toBe("127.0.0.1");
    });

    it("should skip audit logging if context.skipAudit is true", async () => {
      const createMock = vi.fn();
      const mockRequest = {
        payload: { create: createMock },
      } as unknown as PayloadRequest;

      const hook = createAuditAfterChangeHook("orders");

      await hook({
        collection: dummyCollection as unknown as SanitizedCollectionConfig,
        data: { id: "100" },
        doc: { id: "100" },
        previousDoc: { id: "100" },
        operation: "update",
        req: mockRequest,
        context: { skipAudit: true },
      });

      expect(createMock).not.toHaveBeenCalled();
    });

    it("should record deletion audit log on afterDelete", async () => {
      const createMock = vi.fn().mockResolvedValue({});
      const mockRequest = {
        user: { id: "admin-1", email: "admin@example.com" },
        payload: { create: createMock },
      } as unknown as PayloadRequest;

      const hook = createAuditAfterDeleteHook("orders");

      await hook({
        collection: dummyCollection as unknown as SanitizedCollectionConfig,
        doc: { id: "100", title: "Order A" },
        id: "100",
        req: mockRequest,
        context: {},
      });

      expect(createMock).toHaveBeenCalledTimes(1);
      const payloadArgument = createMock.mock.calls[0][0];
      expect(payloadArgument.data.action).toBe("delete");
      expect(payloadArgument.data.documentId).toBe("100");
    });

    it("should redact DEFAULT_SENSITIVE_FIELDS from create, update, delete, and global snapshots", async () => {
      const createMock = vi.fn().mockResolvedValue({});
      const mockRequest = {
        user: { id: "admin-1", email: "admin@example.com" },
        payload: { create: createMock },
      } as unknown as PayloadRequest;

      const sensitiveUser = {
        id: "u-1",
        email: "user@example.com",
        password: "secret",
        hash: "h1",
        salt: "s1",
        resetPasswordToken: "tok",
        sessions: [{ id: "sess-1" }],
        apiKey: "key-1",
        totpSecret: "totp-1",
        clientSecret: "csec-1",
        customSecret: "custom-1",
      };

      const afterChange = createAuditAfterChangeHook("users", {
        collectionOptions: { excludeFields: ["customSecret"] },
      });
      await afterChange({
        collection: usersCollection as unknown as SanitizedCollectionConfig,
        data: sensitiveUser,
        doc: sensitiveUser,
        previousDoc: {},
        operation: "create",
        req: mockRequest,
        context: {},
      });

      const createSnapshot = createMock.mock.calls[0][0].data.snapshot as Record<string, unknown>;
      expect(createSnapshot).toEqual({ id: "u-1", email: "user@example.com" });

      const afterDelete = createAuditAfterDeleteHook("users", {
        collectionOptions: { excludeFields: ["customSecret"] },
      });
      await afterDelete({
        collection: usersCollection as unknown as SanitizedCollectionConfig,
        doc: sensitiveUser,
        id: "u-1",
        req: mockRequest,
        context: {},
      });

      const deleteSnapshot = createMock.mock.calls[1][0].data.snapshot as Record<string, unknown>;
      expect(deleteSnapshot).toEqual({ id: "u-1", email: "user@example.com" });

      const globalHook = createAuditGlobalAfterChangeHook("site-settings", {
        globalOptions: { trackSnapshot: true, excludeFields: ["customSecret"] },
      });
      await globalHook({
        global: dummyGlobal as unknown as SanitizedGlobalConfig,
        data: { maintenanceMode: false, clientSecret: "csec-1", customSecret: "custom-1" },
        doc: { maintenanceMode: false, clientSecret: "csec-1", customSecret: "custom-1" },
        previousDoc: { maintenanceMode: true },
        req: mockRequest,
        context: {},
      });

      const globalSnapshot = createMock.mock.calls[2][0].data.snapshot as Record<string, unknown>;
      expect(globalSnapshot).toEqual({ maintenanceMode: false });
    });

    it("should omit snapshots on create and delete when trackSnapshot is explicitly false", async () => {
      const createMock = vi.fn().mockResolvedValue({});
      const mockRequest = {
        user: { id: "admin-1", email: "admin@example.com" },
        payload: { create: createMock },
      } as unknown as PayloadRequest;

      const afterChange = createAuditAfterChangeHook("orders", {
        collectionOptions: { trackSnapshot: false },
      });
      await afterChange({
        collection: dummyCollection as unknown as SanitizedCollectionConfig,
        data: { id: "100", title: "Order A" },
        doc: { id: "100", title: "Order A" },
        previousDoc: {},
        operation: "create",
        req: mockRequest,
        context: {},
      });
      expect(createMock.mock.calls[0][0].data.snapshot).toBeUndefined();

      const afterDelete = createAuditAfterDeleteHook("orders", {
        collectionOptions: { trackSnapshot: false },
      });
      await afterDelete({
        collection: dummyCollection as unknown as SanitizedCollectionConfig,
        doc: { id: "100", title: "Order A" },
        id: "100",
        req: mockRequest,
        context: {},
      });
      expect(createMock.mock.calls[1][0].data.snapshot).toBeUndefined();
    });

    it("should record login audit log on afterLogin", async () => {
      const createMock = vi.fn().mockResolvedValue({});
      const mockRequest = {
        payload: { create: createMock },
      } as unknown as PayloadRequest;

      const hook = createAuditAfterLoginHook("users");

      await hook({
        collection: usersCollection as unknown as SanitizedCollectionConfig,
        user: { id: "user-123", email: "user@example.com" } as unknown as TypeWithID,
        token: "jwt-token",
        req: mockRequest,
        context: {},
      });

      expect(createMock).toHaveBeenCalledTimes(1);
      const payloadArgument = createMock.mock.calls[0][0];
      expect(payloadArgument.data.action).toBe("login");
      expect(payloadArgument.data.documentId).toBe("user-123");
      expect(payloadArgument.data.userEmail).toBe("user@example.com");
    });

    it("should record global settings change on global afterChange", async () => {
      const createMock = vi.fn().mockResolvedValue({});
      const mockRequest = {
        user: { id: "admin-1", email: "admin@example.com" },
        payload: { create: createMock },
      } as unknown as PayloadRequest;

      const hook = createAuditGlobalAfterChangeHook("site-settings", {
        globalOptions: { trackDiff: true },
      });

      const previousDocument = { maintenanceMode: true };
      const newDocument = { maintenanceMode: false };

      await hook({
        global: dummyGlobal as unknown as SanitizedGlobalConfig,
        data: newDocument,
        doc: newDocument,
        previousDoc: previousDocument,
        req: mockRequest,
        context: {},
      });

      expect(createMock).toHaveBeenCalledTimes(1);
      const payloadArgument = createMock.mock.calls[0][0];
      expect(payloadArgument.data.action).toBe("update");
      expect(payloadArgument.data.collectionName).toBe("global:site-settings");
      expect(payloadArgument.data.documentId).toBe("site-settings");
      expect(payloadArgument.data.changes).toEqual({
        maintenanceMode: { before: true, after: false },
      });
      expect(payloadArgument.data.summary).toContain("Updated global settings 'site-settings'");
    });

    it("should register prune task into config.jobs.tasks when retention is configured", async () => {
      const initialConfig = {
        collections: [dummyCollection],
      } as unknown as Config;

      const plugin = auditPlugin({
        retention: {
          days: 60,
          job: {
            taskSlug: "pruneAuditLogs",
            cron: "0 4 * * *",
          },
        },
      });

      const updatedConfig = await plugin(initialConfig);

      expect(updatedConfig.jobs?.tasks).toBeDefined();
      expect(updatedConfig.jobs?.tasks?.length).toBe(1);
      expect(updatedConfig.jobs?.tasks?.[0].slug).toBe("pruneAuditLogs");
    });

    it("should protect /prune endpoint against non-admin requests", async () => {
      const collection = createAuditLogsCollection();
      const endpoints = Array.isArray(collection.endpoints) ? collection.endpoints : [];
      const pruneEndpoint = endpoints.find((endpoint) => endpoint.path === "/prune");

      expect(pruneEndpoint).toBeDefined();

      if (!pruneEndpoint || typeof pruneEndpoint.handler !== "function") {
        return;
      }

      const nonAdminRequest = {
        user: { role: "customer", collection: "users" },
      } as unknown as PayloadRequest;

      const response = (await pruneEndpoint.handler(nonAdminRequest)) as Response;
      expect(response.status).toBe(403);

      const otherCollectionAdminRequest = {
        user: { role: "admin", collection: "customers" },
      } as unknown as PayloadRequest;

      const otherCollectionResponse = (await pruneEndpoint.handler(
        otherCollectionAdminRequest,
      )) as Response;
      expect(otherCollectionResponse.status).toBe(403);

      const infoMock = vi.fn();
      const adminRequest = {
        user: { id: "admin-1", email: "admin@example.com", role: "admin", collection: "users" },
        text: vi.fn().mockResolvedValue(JSON.stringify({ days: 30 })),
        payload: {
          delete: vi.fn().mockResolvedValue({ docs: [] }),
          logger: { info: infoMock },
        },
      } as unknown as PayloadRequest;

      const adminResponse = (await pruneEndpoint.handler(adminRequest)) as Response;
      expect(adminResponse.status).toBe(200);
      expect(infoMock).toHaveBeenCalledTimes(1);

      const malformedJsonRequest = {
        user: { role: "admin", collection: "users" },
        text: vi.fn().mockResolvedValue("{invalid-json"),
        payload: {
          delete: vi.fn(),
        },
      } as unknown as PayloadRequest;

      const malformedResponse = (await pruneEndpoint.handler(malformedJsonRequest)) as Response;
      expect(malformedResponse.status).toBe(400);
    });

    it("omits audit-logs.user relationship when actor belongs to another auth collection (SEC-05)", async () => {
      const plugin = auditPlugin({
        collections: {
          orders: {},
        },
        globals: {
          "site-settings": {},
        },
        usersCollectionSlug: "users",
      });

      const baseConfig = {
        collections: [
          { slug: "users", fields: [] },
          { slug: "orders", fields: [] },
        ],
        globals: [{ slug: "site-settings", fields: [] }],
      } as unknown as Config;

      const config = await plugin(baseConfig);
      const ordersCol = config.collections?.find((c) => c.slug === "orders");
      const globalCol = config.globals?.find((g) => g.slug === "site-settings");

      const afterChange = ordersCol?.hooks?.afterChange?.[0];
      const afterDelete = ordersCol?.hooks?.afterDelete?.[0];
      const globalAfterChange = globalCol?.hooks?.afterChange?.[0];

      const createMock = vi.fn().mockResolvedValue({});
      const customerRequest = {
        user: { id: 1, email: "customer@example.com", collection: "customers" },
        payload: { create: createMock, logger: { error: vi.fn() } },
        headers: new Headers(),
      } as unknown as PayloadRequest;

      await afterChange?.({
        doc: { id: "ord-1", status: "paid" },
        previousDoc: { id: "ord-1", status: "pending" },
        operation: "update",
        req: customerRequest,
        context: {},
      } as never);

      await afterDelete?.({
        doc: { id: "ord-1", status: "paid" },
        id: "ord-1",
        req: customerRequest,
        context: {},
      } as never);

      await globalAfterChange?.({
        doc: { maintenanceMode: true },
        previousDoc: { maintenanceMode: false },
        req: customerRequest,
        context: {},
      } as never);

      expect(createMock).toHaveBeenCalledTimes(3);
      for (const call of createMock.mock.calls) {
        expect(call[0].data.user).toBeUndefined();
        expect(call[0].data.userEmail).toBe("customer@example.com");
      }

      // Matching usersCollectionSlug still links the relationship
      createMock.mockClear();
      const adminRequest = {
        user: { id: 1, email: "admin@example.com", collection: "users" },
        payload: { create: createMock, logger: { error: vi.fn() } },
        headers: new Headers(),
      } as unknown as PayloadRequest;

      await afterChange?.({
        doc: { id: "ord-2", status: "shipped" },
        previousDoc: { id: "ord-2", status: "paid" },
        operation: "update",
        req: adminRequest,
        context: {},
      } as never);

      expect(createMock).toHaveBeenCalledTimes(1);
      expect(createMock.mock.calls[0]?.[0].data.user).toBe(1);
      expect(createMock.mock.calls[0]?.[0].data.userEmail).toBe("admin@example.com");

      // Missing user.collection fails closed on the relationship link while keeping userEmail
      createMock.mockClear();
      const missingCollectionRequest = {
        user: { id: 1, email: "untyped@example.com" },
        payload: { create: createMock, logger: { error: vi.fn() } },
        headers: new Headers(),
      } as unknown as PayloadRequest;

      await afterChange?.({
        doc: { id: "ord-3", status: "delivered" },
        previousDoc: { id: "ord-3", status: "shipped" },
        operation: "update",
        req: missingCollectionRequest,
        context: {},
      } as never);

      expect(createMock).toHaveBeenCalledTimes(1);
      expect(createMock.mock.calls[0]?.[0].data.user).toBeUndefined();
      expect(createMock.mock.calls[0]?.[0].data.userEmail).toBe("untyped@example.com");
    });

    it("enforces includeFields allowlist on create, delete, and global snapshots (SEC-12)", async () => {
      const plugin = auditPlugin({
        collections: {
          customers: { includeFields: ["status", "plan"] },
        },
        globals: {
          "billing-config": { includeFields: ["currency"], trackSnapshot: true },
        },
      });

      const config = await plugin({
        collections: [{ slug: "customers", fields: [] }],
        globals: [{ slug: "billing-config", fields: [] }],
      } as unknown as Config);

      const customersCol = config.collections?.find((c) => c.slug === "customers");
      const billingGlobal = config.globals?.find((g) => g.slug === "billing-config");
      const createMock = vi.fn().mockResolvedValue({});
      const req = {
        user: { id: "admin-1", email: "admin@example.com", collection: "users" },
        payload: { create: createMock, logger: { error: vi.fn() } },
        headers: new Headers(),
      } as unknown as PayloadRequest;

      await customersCol?.hooks?.afterChange?.[0]?.({
        doc: { id: "c-1", status: "active", plan: "pro", nif: "123456789", iban: "PT500000" },
        operation: "create",
        req,
        context: {},
      } as never);

      await customersCol?.hooks?.afterDelete?.[0]?.({
        doc: { id: "c-1", status: "active", plan: "pro", nif: "123456789", iban: "PT500000" },
        id: "c-1",
        req,
        context: {},
      } as never);

      await billingGlobal?.hooks?.afterChange?.[0]?.({
        doc: { currency: "EUR", taxId: "PT999999999" },
        previousDoc: { currency: "USD", taxId: "PT999999999" },
        req,
        context: {},
      } as never);

      expect(createMock).toHaveBeenCalledTimes(3);
      expect(createMock.mock.calls[0]?.[0].data.snapshot).toEqual({
        status: "active",
        plan: "pro",
      });
      expect(createMock.mock.calls[1]?.[0].data.snapshot).toEqual({
        status: "active",
        plan: "pro",
      });
      expect(createMock.mock.calls[2]?.[0].data.snapshot).toEqual({
        currency: "EUR",
      });
    });

    it("records redacted audit entry when only sensitive fields change (SEC-22)", async () => {
      const plugin = auditPlugin({
        collections: {
          users: {},
        },
      });

      const config = await plugin({
        collections: [{ slug: "users", fields: [] }],
      } as unknown as Config);

      const usersCol = config.collections?.find((c) => c.slug === "users");
      const createMock = vi.fn().mockResolvedValue({});
      const req = {
        user: { id: "user-1", email: "user@example.com", collection: "users" },
        payload: { create: createMock, logger: { error: vi.fn() } },
        headers: new Headers(),
      } as unknown as PayloadRequest;

      await usersCol?.hooks?.afterChange?.[0]?.({
        doc: { id: "user-1", email: "user@example.com", hash: "new-secret-hash" },
        previousDoc: { id: "user-1", email: "user@example.com", hash: "old-secret-hash" },
        operation: "update",
        req,
        context: {},
      } as never);

      expect(createMock).toHaveBeenCalledTimes(1);
      expect(createMock.mock.calls[0]?.[0].data.changes).toEqual({
        hash: { before: "[REDACTED]", after: "[REDACTED]" },
      });
      expect(JSON.stringify(createMock.mock.calls[0]?.[0].data)).not.toContain("secret-hash");
    });

    it("preserves numeric ID 0 and enforces usersCollectionSlug on afterLogin and afterLogout", async () => {
      const plugin = auditPlugin({
        trackAuth: true,
        usersCollectionSlug: "users",
      });

      const config = await plugin({
        collections: [{ slug: "users", auth: true, fields: [] }],
      } as unknown as Config);

      const usersCol = config.collections?.find((c) => c.slug === "users");
      const afterLogin = usersCol?.hooks?.afterLogin?.[0];
      const afterLogout = usersCol?.hooks?.afterLogout?.[0];

      const createMock = vi.fn().mockResolvedValue({});
      const baseReq = {
        payload: { create: createMock, logger: { error: vi.fn() } },
        headers: new Headers(),
      };

      // Numeric ID 0 on matching collection preserves numeric relationship ID and stringified documentId
      const zeroUser = { id: 0, email: "root@example.com", collection: "users" };
      await afterLogin?.({
        user: zeroUser,
        req: baseReq as unknown as PayloadRequest,
        context: {},
      } as never);
      await afterLogout?.({
        req: { ...baseReq, user: zeroUser } as unknown as PayloadRequest,
        context: {},
      } as never);

      expect(createMock).toHaveBeenCalledTimes(2);
      expect(createMock.mock.calls[0]?.[0].data).toMatchObject({
        action: "login",
        documentId: "0",
        user: 0,
        userEmail: "root@example.com",
      });
      expect(createMock.mock.calls[1]?.[0].data).toMatchObject({
        action: "logout",
        documentId: "0",
        user: 0,
        userEmail: "root@example.com",
      });

      // Foreign auth collection omits relationship ID while keeping display identifier
      createMock.mockClear();
      const foreignUser = { id: 7, name: "External Customer", collection: "customers" };
      await afterLogin?.({
        user: foreignUser,
        req: baseReq as unknown as PayloadRequest,
        context: {},
      } as never);
      await afterLogout?.({
        req: { ...baseReq, user: foreignUser } as unknown as PayloadRequest,
        context: {},
      } as never);

      expect(createMock).toHaveBeenCalledTimes(2);
      expect(createMock.mock.calls[0]?.[0].data.user).toBeUndefined();
      expect(createMock.mock.calls[0]?.[0].data.documentId).toBe("7");
      expect(createMock.mock.calls[0]?.[0].data.userEmail).toBe("External Customer");
      expect(createMock.mock.calls[1]?.[0].data.user).toBeUndefined();
      expect(createMock.mock.calls[1]?.[0].data.documentId).toBe("7");
      expect(createMock.mock.calls[1]?.[0].data.userEmail).toBe("External Customer");
    });
  });
});
