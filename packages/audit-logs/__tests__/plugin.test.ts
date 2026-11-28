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
    slug: "print-orders",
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

    it("should allow admin read access by default", () => {
      const collection = createAuditLogsCollection();
      const canRead = collection.access?.read as (arguments_: {
        req: { user?: { role?: string } };
      }) => boolean;

      expect(canRead({ req: { user: { role: "admin" } } })).toBe(true);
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
      expect(updatedConfig.collections?.[0].slug).toBe("print-orders");
    });

    it("should inject audit-logs collection and hooks into monitored collections and globals", async () => {
      const initialConfig = {
        collections: [dummyCollection, usersCollection],
        globals: [dummyGlobal],
      } as unknown as Config;

      const plugin = auditPlugin({
        collections: {
          "print-orders": { trackDiff: true },
        },
        globals: {
          "site-settings": { trackDiff: true },
        },
        trackAuth: true,
      });

      const updatedConfig = await plugin(initialConfig);

      // Should have print-orders, users, and audit-logs
      expect(updatedConfig.collections?.length).toBe(3);
      const auditCol = updatedConfig.collections?.find((c) => c.slug === "audit-logs");
      expect(auditCol).toBeDefined();

      const ordersCol = updatedConfig.collections?.find((c) => c.slug === "print-orders");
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

      const ordersCol = updatedConfig.collections?.find((c) => c.slug === "print-orders");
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

      const hook = createAuditAfterChangeHook("print-orders", {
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
      expect(payloadArgument.data.collectionName).toBe("print-orders");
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

      const hook = createAuditAfterChangeHook("print-orders");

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

      const hook = createAuditAfterDeleteHook("print-orders");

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
        user: { role: "customer" },
      } as unknown as PayloadRequest;

      const response = (await pruneEndpoint.handler(nonAdminRequest)) as Response;
      expect(response.status).toBe(403);

      const adminRequest = {
        user: { role: "admin" },
        json: vi.fn().mockResolvedValue({ days: 30 }),
        payload: {
          delete: vi.fn().mockResolvedValue({ docs: [] }),
        },
      } as unknown as PayloadRequest;

      const adminResponse = (await pruneEndpoint.handler(adminRequest)) as Response;
      expect(adminResponse.status).toBe(200);
    });
  });
});
