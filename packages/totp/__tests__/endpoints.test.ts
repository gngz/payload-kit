import type { Config, PayloadRequest } from "payload";
import { describe, expect, it, vi } from "vitest";

import {
  COOKIE_PENDING_SETUP_NAME,
  COOKIE_VERIFIED_MFA_NAME,
  generateTotpCode,
  resolveTotpPluginOptions,
  totpPlugin,
} from "../src";
import type { TotpPluginOptions, TotpUserDocument } from "../src";

const PAYLOAD_SECRET = "test-secret-for-totp-endpoint-suite-123456";
const HOST_VERIFIED_COOKIE = `__Host-${COOKIE_VERIFIED_MFA_NAME}`;
const HOST_PENDING_SETUP_COOKIE = `__Host-${COOKIE_PENDING_SETUP_NAME}`;

function extractCookieValue(response: Response, cookieName: string): string | undefined {
  const setCookies = response.headers.getSetCookie?.() ?? [];
  for (const header of setCookies) {
    const [firstPart] = header.split(";", 1);
    if (firstPart?.startsWith(`${cookieName}=`)) {
      return decodeURIComponent(firstPart.slice(cookieName.length + 1));
    }
  }
  return undefined;
}

function createHarness(pluginOptions: TotpPluginOptions = {}) {
  const resolved = resolveTotpPluginOptions(pluginOptions);
  const usersStore = new Map<string, TotpUserDocument>([
    [
      "user-1",
      {
        id: "user-1",
        email: "alice@example.com",
        totpEnabled: false,
        totpSecret: null,
        totpBackupCodes: null,
        totpLastUsedCounter: null,
        totpVerifiedAt: null,
        totpFailedAttempts: 0,
      },
    ],
  ]);

  const config = totpPlugin(pluginOptions)({
    collections: [{ slug: resolved.userCollectionSlug, auth: true, fields: [] }],
    endpoints: [],
  } as never) as Config;

  const endpoints = new Map(
    (config.endpoints ?? []).map((endpoint) => [`${endpoint.method}:${endpoint.path}`, endpoint]),
  );

  const mockPayload = {
    secret: PAYLOAD_SECRET,
    config: {
      cookiePrefix: "payload",
      serverURL: "https://example.com",
    },
    findByID: vi.fn(async ({ id }: { id: string | number }) => {
      const user = usersStore.get(String(id));
      if (!user) {
        throw new Error("Not found");
      }
      return { ...user };
    }),
    update: vi.fn(
      async (arguments_: {
        id?: string | number;
        where?: { and?: Array<Record<string, { equals?: unknown; exists?: boolean }>> };
        data: Record<string, unknown>;
      }) => {
        if (arguments_.where?.and) {
          const idClause = arguments_.where.and.find((clause) => "id" in clause);
          const counterClause = arguments_.where.and.find(
            (clause) => "totpLastUsedCounter" in clause,
          );
          const targetId = String(idClause?.id?.equals ?? "");
          const existing = usersStore.get(targetId);
          if (!existing) return { docs: [] };
          if (counterClause) {
            const isMatchingCounter =
              "equals" in counterClause.totpLastUsedCounter!
                ? existing.totpLastUsedCounter === counterClause.totpLastUsedCounter!.equals
                : existing.totpLastUsedCounter === null ||
                  existing.totpLastUsedCounter === undefined;
            if (!isMatchingCounter) return { docs: [] };
          }
          const updated = { ...existing, ...arguments_.data } as TotpUserDocument;
          usersStore.set(targetId, updated);
          return { docs: [{ ...updated }] };
        }

        const existing = usersStore.get(String(arguments_.id));
        if (!existing) {
          throw new Error("Not found");
        }
        const updated = { ...existing, ...arguments_.data } as TotpUserDocument;
        usersStore.set(String(arguments_.id), updated);
        return { ...updated };
      },
    ),
  };

  async function callEndpoint(
    method: "get" | "post",
    path: string,
    options: {
      body?: Record<string, unknown>;
      cookies?: Record<string, string>;
      user?: { id: string; collection?: string; _sid?: string } | null;
    } = {},
  ): Promise<Response> {
    const endpoint = endpoints.get(`${method}:${path}`);
    if (!endpoint) {
      throw new Error(`Endpoint ${method}:${path} not registered`);
    }

    const headers = new Headers();
    if (options.cookies && Object.keys(options.cookies).length > 0) {
      headers.set(
        "cookie",
        Object.entries(options.cookies)
          .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
          .join("; "),
      );
    }

    const request = {
      payload: mockPayload,
      headers,
      context: {},
      user: options.user ?? null,
      json: async () => options.body,
    } as unknown as PayloadRequest;

    return endpoint.handler(request);
  }

  return { callEndpoint, usersStore, mockPayload };
}

describe("TOTP endpoints end-to-end flows", () => {
  it("completes setup, verify-setup, status, verify with anti-replay/backup code, and disable", async () => {
    const { callEndpoint } = createHarness({ issuer: "Acme", backupCodeCount: 4 });
    const authedUser = { id: "user-1", collection: "users", _sid: "session-1" };

    // 1. Unauthenticated status -> 401
    const unauthStatus = await callEndpoint("get", "/totp/status");
    expect(unauthStatus.status).toBe(401);

    // 2. Setup generates secret + otpauthUrl + __Host- pending setup cookie
    const setupResponse = await callEndpoint("post", "/totp/setup", { user: authedUser });
    expect(setupResponse.status).toBe(200);
    const setupData = (await setupResponse.json()) as { secret: string; otpauthUrl: string };
    expect(setupData.otpauthUrl).toContain("otpauth://totp/Acme:alice%40example.com");
    const setupCookie = extractCookieValue(setupResponse, HOST_PENDING_SETUP_COOKIE);
    expect(setupCookie).toBeDefined();

    // 3. Verify setup with wrong code fails
    const badVerifySetup = await callEndpoint("post", "/totp/verify-setup", {
      user: authedUser,
      cookies: { [HOST_PENDING_SETUP_COOKIE]: setupCookie! },
      body: { code: "000000" },
    });
    expect(badVerifySetup.status).toBe(400);

    // 4. Verify setup with valid code enables TOTP, sets verified cookie, returns backup codes
    const initialCode = generateTotpCode(setupData.secret);
    const verifySetupResponse = await callEndpoint("post", "/totp/verify-setup", {
      user: authedUser,
      cookies: { [HOST_PENDING_SETUP_COOKIE]: setupCookie! },
      body: { code: initialCode },
    });
    expect(verifySetupResponse.status).toBe(200);
    const verifySetupData = (await verifySetupResponse.json()) as {
      enabled: boolean;
      backupCodes: string[];
    };
    expect(verifySetupData.enabled).toBe(true);
    expect(verifySetupData.backupCodes).toHaveLength(4);
    const verifiedCookie = extractCookieValue(verifySetupResponse, HOST_VERIFIED_COOKIE);
    expect(verifiedCookie).toBeDefined();

    // 5. Status reflects enabled + verified state
    const statusResponse = await callEndpoint("get", "/totp/status", {
      user: authedUser,
      cookies: { [HOST_VERIFIED_COOKIE]: verifiedCookie! },
    });
    expect(await statusResponse.json()).toMatchObject({
      enabled: true,
      verified: true,
      remainingBackupCodes: 4,
      required: false,
    });

    // 6. Replay of the exact code used during setup is rejected (anti-replay)
    const replayAttempt = await callEndpoint("post", "/totp/verify", {
      user: authedUser,
      body: { code: initialCode },
    });
    expect(replayAttempt.status).toBe(401);

    // 7. Backup code succeeds, consumes 1 code, and sets verified cookie
    const backupVerify = await callEndpoint("post", "/totp/verify", {
      user: authedUser,
      body: { code: verifySetupData.backupCodes[0]! },
    });
    expect(backupVerify.status).toBe(200);
    expect(await backupVerify.json()).toEqual({
      verified: true,
      usedBackupCode: true,
      remainingBackupCodes: 3,
    });
    const backupVerifyCookie = extractCookieValue(backupVerify, HOST_VERIFIED_COOKIE);
    expect(backupVerifyCookie).toBeDefined();

    // 8. Disable without verified cookie is rejected with 403
    const unverifiedDisable = await callEndpoint("post", "/totp/disable", {
      user: authedUser,
      body: { code: verifySetupData.backupCodes[1]! },
    });
    expect(unverifiedDisable.status).toBe(403);

    // 9. Disable with verified cookie + backup code succeeds and clears verified cookie
    const disableResponse = await callEndpoint("post", "/totp/disable", {
      user: authedUser,
      cookies: { [HOST_VERIFIED_COOKIE]: backupVerifyCookie! },
      body: { code: verifySetupData.backupCodes[1]! },
    });
    expect(disableResponse.status).toBe(200);
    expect(await disableResponse.json()).toEqual({ enabled: false });
    expect(extractCookieValue(disableResponse, HOST_VERIFIED_COOKIE)).toBe("");
  });

  it("blocks disabling when enforce is true and enforces server-side attempt limits", async () => {
    const { callEndpoint, usersStore } = createHarness({ enforce: true });
    const authedUser = { id: "user-1", collection: "users" };

    // Enroll user
    const setupResponse = await callEndpoint("post", "/totp/setup", { user: authedUser });
    const { secret } = (await setupResponse.json()) as { secret: string };
    const setupCookie = extractCookieValue(setupResponse, HOST_PENDING_SETUP_COOKIE)!;
    const verifySetupRes = await callEndpoint("post", "/totp/verify-setup", {
      user: authedUser,
      cookies: { [HOST_PENDING_SETUP_COOKIE]: setupCookie },
      body: { code: generateTotpCode(secret) },
    });
    const verifiedCookie = extractCookieValue(verifySetupRes, HOST_VERIFIED_COOKIE)!;

    // Disabling refused with 403 because enforce is true
    const disableResponse = await callEndpoint("post", "/totp/disable", {
      user: authedUser,
      cookies: { [HOST_VERIFIED_COOKIE]: verifiedCookie },
      body: { code: "123456" },
    });
    expect(disableResponse.status).toBe(403);

    // Regenerate backup codes requires verified session + valid TOTP code
    usersStore.get("user-1")!.totpLastUsedCounter = null;
    const unverifiedRegen = await callEndpoint("post", "/totp/backup-codes", {
      user: authedUser,
      body: { code: generateTotpCode(secret) },
    });
    expect(unverifiedRegen.status).toBe(403);

    const goodRegen = await callEndpoint("post", "/totp/backup-codes", {
      user: authedUser,
      cookies: { [HOST_VERIFIED_COOKIE]: verifiedCookie },
      body: { code: generateTotpCode(secret) },
    });
    expect(goodRegen.status).toBe(200);
    expect(((await goodRegen.json()) as { backupCodes: string[] }).backupCodes).toHaveLength(8);

    // Server-side attempt lockout (MAX_FAILED_ATTEMPTS = 5)
    for (let attempt = 1; attempt < 5; attempt += 1) {
      const failed = await callEndpoint("post", "/totp/verify", {
        user: authedUser,
        body: { code: "000000" },
      });
      expect(failed.status).toBe(401);
      expect(await failed.json()).toMatchObject({ remainingAttempts: 5 - attempt });
    }

    const locked = await callEndpoint("post", "/totp/verify", {
      user: authedUser,
      body: { code: "000000" },
    });
    expect(locked.status).toBe(429);
  });
});
