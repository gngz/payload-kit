import type { Config, PayloadRequest } from "payload";
import { describe, expect, it, vi } from "vitest";

import {
  COOKIE_PENDING_MFA_NAME,
  COOKIE_PENDING_SETUP_NAME,
  generateTotpCode,
  resolveTotpPluginOptions,
  totpPlugin,
} from "../src";
import type { TotpPluginOptions, TotpUserDocument } from "../src";

vi.mock("payload", async (importOriginal) => {
  const actual = await importOriginal<typeof import("payload")>();
  return {
    ...actual,
    generatePayloadCookie: vi.fn(
      ({ cookiePrefix, token }: { cookiePrefix: string; token: string }) =>
        `${cookiePrefix}-token=${token}; Path=/; HttpOnly`,
    ),
    getFieldsToSign: vi.fn(({ user, email }: { user: { id: string }; email: string }) => ({
      id: user.id,
      email,
    })),
    jwtSign: vi.fn(async () => ({ token: "mock-payload-jwt" })),
  };
});

vi.mock("payload/shared", () => ({
  addSessionToUser: vi.fn(async () => ({ sid: "mock-session-id" })),
}));

const PAYLOAD_SECRET = "test-secret-for-totp-endpoint-suite-123456";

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
    collections: {
      [resolved.userCollectionSlug]: {
        config: {
          slug: resolved.userCollectionSlug,
          auth: { tokenExpiration: 7200, useSessions: true },
          hooks: {},
        },
      },
    },
    login: vi.fn(async ({ data }: { data: { email: string; password: string } }) => {
      if (data.email === "alice@example.com" && data.password === "CorrectHorse1!") {
        return { token: "direct-login-jwt", user: usersStore.get("user-1") };
      }
      throw new Error("Invalid credentials");
    }),
    findByID: vi.fn(async ({ id }: { id: string | number }) => {
      const user = usersStore.get(String(id));
      if (!user) {
        throw new Error("Not found");
      }
      return { ...user };
    }),
    update: vi.fn(async ({ id, data }: { id: string | number; data: Record<string, unknown> }) => {
      const existing = usersStore.get(String(id));
      if (!existing) {
        throw new Error("Not found");
      }
      const updated = { ...existing, ...data } as TotpUserDocument;
      usersStore.set(String(id), updated);
      return { ...updated };
    }),
  };

  async function callEndpoint(
    method: "get" | "post",
    path: string,
    options: {
      body?: Record<string, unknown>;
      cookies?: Record<string, string>;
      user?: { id: string; collection?: string } | null;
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
  it("completes setup, verify-setup, status, two-step login, backup code consumption, and disable", async () => {
    const { callEndpoint } = createHarness({ issuer: "Acme", backupCodeCount: 4 });

    // 1. Unauthenticated status -> 401
    const unauthStatus = await callEndpoint("get", "/totp/status");
    expect(unauthStatus.status).toBe(401);

    // 2. Direct login before TOTP is enabled issues session cookie directly
    const directLogin = await callEndpoint("post", "/totp/login", {
      body: { email: "alice@example.com", password: "CorrectHorse1!" },
    });
    expect(directLogin.status).toBe(200);
    expect(await directLogin.json()).toMatchObject({
      requiresTotp: false,
      requiresSetup: false,
      user: { id: "user-1", email: "alice@example.com" },
    });
    expect(extractCookieValue(directLogin, "payload-token")).toBe("direct-login-jwt");

    // 3. Setup generates secret + otpauthUrl + pending setup cookie
    const setupResponse = await callEndpoint("post", "/totp/setup", {
      user: { id: "user-1", collection: "users" },
    });
    expect(setupResponse.status).toBe(200);
    const setupData = (await setupResponse.json()) as { secret: string; otpauthUrl: string };
    expect(setupData.otpauthUrl).toContain("otpauth://totp/Acme:alice%40example.com");
    const setupCookie = extractCookieValue(setupResponse, COOKIE_PENDING_SETUP_NAME);
    expect(setupCookie).toBeDefined();

    // 4. Verify setup with wrong code fails
    const badVerifySetup = await callEndpoint("post", "/totp/verify-setup", {
      user: { id: "user-1", collection: "users" },
      cookies: { [COOKIE_PENDING_SETUP_NAME]: setupCookie! },
      body: { code: "000000" },
    });
    expect(badVerifySetup.status).toBe(400);

    // 5. Verify setup with valid code enables TOTP and returns backup codes
    const initialCode = generateTotpCode(setupData.secret);
    const verifySetupResponse = await callEndpoint("post", "/totp/verify-setup", {
      user: { id: "user-1", collection: "users" },
      cookies: { [COOKIE_PENDING_SETUP_NAME]: setupCookie! },
      body: { code: initialCode },
    });
    expect(verifySetupResponse.status).toBe(200);
    const verifySetupData = (await verifySetupResponse.json()) as {
      enabled: boolean;
      backupCodes: string[];
    };
    expect(verifySetupData.enabled).toBe(true);
    expect(verifySetupData.backupCodes).toHaveLength(4);

    // 6. Status reflects enabled state
    const statusResponse = await callEndpoint("get", "/totp/status", {
      user: { id: "user-1", collection: "users" },
    });
    expect(statusResponse.status).toBe(200);
    expect(await statusResponse.json()).toMatchObject({
      enabled: true,
      remainingBackupCodes: 4,
      required: false,
    });

    // 7. Login now requires TOTP and does NOT emit payload-token
    const mfaLogin = await callEndpoint("post", "/totp/login", {
      body: { email: "alice@example.com", password: "CorrectHorse1!", returnTo: "/admin" },
    });
    expect(mfaLogin.status).toBe(200);
    expect(await mfaLogin.json()).toEqual({ requiresTotp: true, requiresSetup: false });
    expect(extractCookieValue(mfaLogin, "payload-token")).toBeUndefined();
    const pendingMfaCookie = extractCookieValue(mfaLogin, COOKIE_PENDING_MFA_NAME);
    expect(pendingMfaCookie).toBeDefined();

    // 8. Replay of the exact code used during setup is rejected (anti-replay)
    const replayAttempt = await callEndpoint("post", "/totp/verify", {
      cookies: { [COOKIE_PENDING_MFA_NAME]: pendingMfaCookie! },
      body: { code: initialCode },
    });
    expect(replayAttempt.status).toBe(401);

    // 9. Backup code succeeds, consumes 1 code, and issues Payload session cookie
    const backupVerify = await callEndpoint("post", "/totp/verify", {
      cookies: { [COOKIE_PENDING_MFA_NAME]: pendingMfaCookie! },
      body: { code: verifySetupData.backupCodes[0]! },
    });
    expect(backupVerify.status).toBe(200);
    const backupVerifyData = (await backupVerify.json()) as {
      verified: boolean;
      usedBackupCode: boolean;
      remainingBackupCodes: number;
      returnTo: string;
      user: Record<string, unknown>;
    };
    expect(backupVerifyData.verified).toBe(true);
    expect(backupVerifyData.usedBackupCode).toBe(true);
    expect(backupVerifyData.remainingBackupCodes).toBe(3);
    expect(backupVerifyData.returnTo).toBe("/admin");
    expect(backupVerifyData.user.totpSecret).toBeUndefined();
    expect(extractCookieValue(backupVerify, "payload-token")).toBe("mock-payload-jwt");

    // 10. Disable with another backup code succeeds
    const disableResponse = await callEndpoint("post", "/totp/disable", {
      user: { id: "user-1", collection: "users" },
      body: { code: verifySetupData.backupCodes[1]! },
    });
    expect(disableResponse.status).toBe(200);
    expect(await disableResponse.json()).toEqual({ enabled: false });
  });

  it("enforces TOTP setup during login and blocks disabling when enforce is true", async () => {
    const { callEndpoint } = createHarness({ enforce: true });

    // Login triggers requiresSetup
    const loginResponse = await callEndpoint("post", "/totp/login", {
      body: { email: "alice@example.com", password: "CorrectHorse1!" },
    });
    expect(loginResponse.status).toBe(200);
    expect(await loginResponse.json()).toEqual({ requiresTotp: false, requiresSetup: true });
    const pendingSetupAuthCookie = extractCookieValue(loginResponse, COOKIE_PENDING_MFA_NAME);
    expect(pendingSetupAuthCookie).toBeDefined();

    // User can call /totp/setup using the pending setup MFA cookie
    const setupResponse = await callEndpoint("post", "/totp/setup", {
      cookies: { [COOKIE_PENDING_MFA_NAME]: pendingSetupAuthCookie! },
    });
    expect(setupResponse.status).toBe(200);
    const { secret } = (await setupResponse.json()) as { secret: string };
    const setupSecretCookie = extractCookieValue(setupResponse, COOKIE_PENDING_SETUP_NAME);

    // Completing verify-setup mints the Payload session cookie directly
    const verifyResponse = await callEndpoint("post", "/totp/verify-setup", {
      cookies: {
        [COOKIE_PENDING_MFA_NAME]: pendingSetupAuthCookie!,
        [COOKIE_PENDING_SETUP_NAME]: setupSecretCookie!,
      },
      body: { code: generateTotpCode(secret) },
    });
    expect(verifyResponse.status).toBe(200);
    expect(extractCookieValue(verifyResponse, "payload-token")).toBe("mock-payload-jwt");

    // Disabling is refused with 403 because enforce is true
    const disableResponse = await callEndpoint("post", "/totp/disable", {
      user: { id: "user-1", collection: "users" },
      body: { code: "123456" },
    });
    expect(disableResponse.status).toBe(403);
  });

  it("invalidates pending MFA challenge after maxPendingAttempts and supports backup code regeneration", async () => {
    const { callEndpoint, usersStore } = createHarness({ maxPendingAttempts: 2 });

    // Enroll user
    const setupResponse = await callEndpoint("post", "/totp/setup", {
      user: { id: "user-1", collection: "users" },
    });
    const { secret } = (await setupResponse.json()) as { secret: string };
    const setupCookie = extractCookieValue(setupResponse, COOKIE_PENDING_SETUP_NAME)!;
    await callEndpoint("post", "/totp/verify-setup", {
      user: { id: "user-1", collection: "users" },
      cookies: { [COOKIE_PENDING_SETUP_NAME]: setupCookie },
      body: { code: generateTotpCode(secret) },
    });

    // Reset lastUsedCounter so we can test valid TOTP code regeneration in the same 30s window
    const user = usersStore.get("user-1")!;
    user.totpLastUsedCounter = null;

    // Regenerate backup codes requires valid TOTP code
    const badRegen = await callEndpoint("post", "/totp/backup-codes", {
      user: { id: "user-1", collection: "users" },
      body: { code: "000000" },
    });
    expect(badRegen.status).toBe(401);

    const goodRegen = await callEndpoint("post", "/totp/backup-codes", {
      user: { id: "user-1", collection: "users" },
      body: { code: generateTotpCode(secret) },
    });
    expect(goodRegen.status).toBe(200);
    expect(((await goodRegen.json()) as { backupCodes: string[] }).backupCodes).toHaveLength(8);

    // Attempt limiting on /totp/verify
    const loginResponse = await callEndpoint("post", "/totp/login", {
      body: { email: "alice@example.com", password: "CorrectHorse1!" },
    });
    const cookie1 = extractCookieValue(loginResponse, COOKIE_PENDING_MFA_NAME)!;

    const fail1 = await callEndpoint("post", "/totp/verify", {
      cookies: { [COOKIE_PENDING_MFA_NAME]: cookie1 },
      body: { code: "000000" },
    });
    expect(fail1.status).toBe(401);
    expect(await fail1.json()).toMatchObject({ remainingAttempts: 1 });
    const cookie2 = extractCookieValue(fail1, COOKIE_PENDING_MFA_NAME)!;

    const fail2 = await callEndpoint("post", "/totp/verify", {
      cookies: { [COOKIE_PENDING_MFA_NAME]: cookie2 },
      body: { code: "000000" },
    });
    expect(fail2.status).toBe(429);
    expect(extractCookieValue(fail2, COOKIE_PENDING_MFA_NAME)).toBe("");
  });

  it("rejects bad login credentials with 401", async () => {
    const { callEndpoint } = createHarness();
    const response = await callEndpoint("post", "/totp/login", {
      body: { email: "alice@example.com", password: "wrong" },
    });
    expect(response.status).toBe(401);
  });
});
