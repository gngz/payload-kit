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
const HOST_PENDING_MFA_COOKIE = `__Host-${COOKIE_PENDING_MFA_NAME}`;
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
        totpChallengeNonce: null,
        sessions: [],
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
        const user = usersStore.get("user-1")!;
        user.sessions = [...(user.sessions ?? []), { id: "temp-login-sid" }];
        return { token: "direct-login-jwt", sid: "temp-login-sid", user: { ...user } };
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
    update: vi.fn(
      async (arguments_: {
        id?: string | number;
        where?: { and?: Array<Record<string, { equals: unknown }>> };
        data: Record<string, unknown>;
      }) => {
        if (arguments_.where?.and) {
          const idClause = arguments_.where.and.find((clause) => "id" in clause);
          const nonceClause = arguments_.where.and.find((clause) => "totpChallengeNonce" in clause);
          const targetId = String(idClause?.id?.equals ?? "");
          const expectedNonce = nonceClause?.totpChallengeNonce?.equals;
          const existing = usersStore.get(targetId);

          if (!existing || existing.totpChallengeNonce !== expectedNonce) {
            return { docs: [] };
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
    const { callEndpoint, usersStore } = createHarness({ issuer: "Acme", backupCodeCount: 4 });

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

    // 3. Setup generates secret + otpauthUrl + __Host- pending setup cookie
    const setupResponse = await callEndpoint("post", "/totp/setup", {
      user: { id: "user-1", collection: "users" },
    });
    expect(setupResponse.status).toBe(200);
    const setupData = (await setupResponse.json()) as { secret: string; otpauthUrl: string };
    expect(setupData.otpauthUrl).toContain("otpauth://totp/Acme:alice%40example.com");
    const setupCookie = extractCookieValue(setupResponse, HOST_PENDING_SETUP_COOKIE);
    expect(setupCookie).toBeDefined();

    // 4. Verify setup with wrong code fails
    const badVerifySetup = await callEndpoint("post", "/totp/verify-setup", {
      user: { id: "user-1", collection: "users" },
      cookies: { [HOST_PENDING_SETUP_COOKIE]: setupCookie! },
      body: { code: "000000" },
    });
    expect(badVerifySetup.status).toBe(400);

    // 5. Verify setup with valid code enables TOTP and returns backup codes
    const initialCode = generateTotpCode(setupData.secret);
    const verifySetupResponse = await callEndpoint("post", "/totp/verify-setup", {
      user: { id: "user-1", collection: "users" },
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

    // 7. Login now requires TOTP, strips premature session, and ignores unsafe returnTo
    const mfaLogin = await callEndpoint("post", "/totp/login", {
      body: { email: "alice@example.com", password: "CorrectHorse1!", returnTo: "/admin" },
    });
    expect(mfaLogin.status).toBe(200);
    expect(await mfaLogin.json()).toEqual({ requiresTotp: true, requiresSetup: false });
    expect(extractCookieValue(mfaLogin, "payload-token")).toBeUndefined();
    expect(usersStore.get("user-1")?.sessions).toEqual([]);
    const pendingMfaCookie = extractCookieValue(mfaLogin, HOST_PENDING_MFA_COOKIE);
    expect(pendingMfaCookie).toBeDefined();

    // 8. Replay of the exact code used during setup is rejected (anti-replay)
    const replayAttempt = await callEndpoint("post", "/totp/verify", {
      cookies: { [HOST_PENDING_MFA_COOKIE]: pendingMfaCookie! },
      body: { code: initialCode },
    });
    expect(replayAttempt.status).toBe(401);

    // 9. Backup code succeeds, consumes 1 code, clears challenge nonce, and issues Payload session cookie
    const backupVerify = await callEndpoint("post", "/totp/verify", {
      cookies: { [HOST_PENDING_MFA_COOKIE]: pendingMfaCookie! },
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
    expect(backupVerifyData.user.totpChallengeNonce).toBeUndefined();
    expect(extractCookieValue(backupVerify, "payload-token")).toBe("mock-payload-jwt");

    // 10. Replaying the already-consumed MFA cookie fails with 401
    const consumedReplay = await callEndpoint("post", "/totp/verify", {
      cookies: { [HOST_PENDING_MFA_COOKIE]: pendingMfaCookie! },
      body: { code: verifySetupData.backupCodes[1]! },
    });
    expect(consumedReplay.status).toBe(401);

    // 11. Disable with another backup code succeeds
    const disableResponse = await callEndpoint("post", "/totp/disable", {
      user: { id: "user-1", collection: "users" },
      body: { code: verifySetupData.backupCodes[1]! },
    });
    expect(disableResponse.status).toBe(200);
    expect(await disableResponse.json()).toEqual({ enabled: false });
  });

  it("enforces TOTP setup during login and blocks disabling when enforce is true", async () => {
    const { callEndpoint } = createHarness({ enforce: true });

    // Login triggers requiresSetup and strips unsafe returnTo
    const loginResponse = await callEndpoint("post", "/totp/login", {
      body: {
        email: "alice@example.com",
        password: "CorrectHorse1!",
        returnTo: "https://evil.example/phish",
      },
    });
    expect(loginResponse.status).toBe(200);
    expect(await loginResponse.json()).toEqual({ requiresTotp: false, requiresSetup: true });
    const pendingSetupAuthCookie = extractCookieValue(loginResponse, HOST_PENDING_MFA_COOKIE);
    expect(pendingSetupAuthCookie).toBeDefined();

    // User can call /totp/setup using the pending setup MFA cookie
    const setupResponse = await callEndpoint("post", "/totp/setup", {
      cookies: { [HOST_PENDING_MFA_COOKIE]: pendingSetupAuthCookie! },
    });
    expect(setupResponse.status).toBe(200);
    const { secret } = (await setupResponse.json()) as { secret: string };
    const setupSecretCookie = extractCookieValue(setupResponse, HOST_PENDING_SETUP_COOKIE);

    // Completing verify-setup mints the Payload session cookie directly
    const verifyResponse = await callEndpoint("post", "/totp/verify-setup", {
      cookies: {
        [HOST_PENDING_MFA_COOKIE]: pendingSetupAuthCookie!,
        [HOST_PENDING_SETUP_COOKIE]: setupSecretCookie!,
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

  it("enforces server-side attempt limits even if the attacker replays the original cookie", async () => {
    const { callEndpoint, usersStore } = createHarness({ maxPendingAttempts: 2 });

    // Enroll user
    const setupResponse = await callEndpoint("post", "/totp/setup", {
      user: { id: "user-1", collection: "users" },
    });
    const { secret } = (await setupResponse.json()) as { secret: string };
    const setupCookie = extractCookieValue(setupResponse, HOST_PENDING_SETUP_COOKIE)!;
    await callEndpoint("post", "/totp/verify-setup", {
      user: { id: "user-1", collection: "users" },
      cookies: { [HOST_PENDING_SETUP_COOKIE]: setupCookie },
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

    // Attempt limiting on /totp/verify — replay the EXACT SAME initial cookie twice
    const loginResponse = await callEndpoint("post", "/totp/login", {
      body: { email: "alice@example.com", password: "CorrectHorse1!" },
    });
    const initialCookie = extractCookieValue(loginResponse, HOST_PENDING_MFA_COOKIE)!;

    const fail1 = await callEndpoint("post", "/totp/verify", {
      cookies: { [HOST_PENDING_MFA_COOKIE]: initialCookie },
      body: { code: "000000" },
    });
    expect(fail1.status).toBe(401);
    expect(await fail1.json()).toMatchObject({ remainingAttempts: 1 });

    // Replaying initialCookie still hits 429 because attempts are tracked server-side
    const fail2 = await callEndpoint("post", "/totp/verify", {
      cookies: { [HOST_PENDING_MFA_COOKIE]: initialCookie },
      body: { code: "000000" },
    });
    expect(fail2.status).toBe(429);
    expect(extractCookieValue(fail2, HOST_PENDING_MFA_COOKIE)).toBe("");

    // Subsequent replay is rejected immediately because challenge nonce was revoked
    const fail3 = await callEndpoint("post", "/totp/verify", {
      cookies: { [HOST_PENDING_MFA_COOKIE]: initialCookie },
      body: { code: generateTotpCode(secret) },
    });
    expect(fail3.status).toBe(401);
  });

  it("rejects bad login credentials with 401", async () => {
    const { callEndpoint } = createHarness();
    const response = await callEndpoint("post", "/totp/login", {
      body: { email: "alice@example.com", password: "wrong" },
    });
    expect(response.status).toBe(401);
  });
});
