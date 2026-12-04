// @vitest-environment node
import type { PayloadRequest } from "payload";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  COOKIE_NONCE_NAME,
  COOKIE_RETURN_TO_NAME,
  COOKIE_STATE_NAME,
  COOKIE_VERIFIER_NAME,
} from "../src/constants";
import { createCallbackHandler } from "../src/endpoints/callback";
import { signState } from "../src/lib/crypto";
import type * as TokenModule from "../src/lib/token";
import { OidcTokenError, resolveUserClaims } from "../src/lib/token";

vi.mock("../src/lib/discovery", () => ({
  getOidcDiscovery: vi.fn().mockResolvedValue({
    issuer: "https://auth.example.com",
    authorization_endpoint: "https://auth.example.com/oauth/authorize",
    token_endpoint: "https://auth.example.com/oauth/token",
    userinfo_endpoint: "https://auth.example.com/oauth/userinfo",
    jwks_uri: "https://auth.example.com/.well-known/jwks.json",
  }),
  normalizeIssuerUrl: (url: string) => url.replace(/\/+$/, ""),
  isMatchingIssuer: (a: string, b: string) => a.replace(/\/+$/, "") === b.replace(/\/+$/, ""),
}));

vi.mock("../src/lib/token", async (importOriginal) => {
  const actual = await importOriginal<typeof TokenModule>();
  return {
    ...actual,
    exchangeCodeForTokens: vi.fn().mockResolvedValue({
      id_token: "mock-id-token",
      access_token: "mock-access-token",
    }),
    resolveUserClaims: vi.fn().mockResolvedValue({
      sub: "test-user-sub-123",
      email: "user@example.com",
      email_verified: true,
      iss: "https://auth.example.com",
      aud: "test-client-id",
      name: "Test User",
      groups: ["admins"],
    }),
  };
});

function createAuthCollectionsMock(hooks?: { beforeLogin?: unknown[]; afterLogin?: unknown[] }) {
  return {
    users: {
      config: {
        slug: "users",
        auth: {
          tokenExpiration: 7200,
          useSessions: true,
          cookies: {
            secure: false,
            sameSite: "Lax",
          },
        },
        hooks,
        fields: [],
      },
    },
  };
}

describe("OIDC createCallbackHandler", () => {
  // nosemgrep: ajinabraham.njsscan.generic.hardcoded_secrets.node_secret
  const secret = "test-secret-12345678901234567890";
  const defaultOptions = {
    issuer: "https://auth.example.com",
    clientId: "test-client-id",
    clientSecret: "test-client-secret",
    autoCreateUser: true,
    roleMapping: {
      claim: "groups",
      userField: "role",
      map: {
        admins: "admin",
      },
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should redirect with sso_missing_code_or_state if parameters are missing", async () => {
    const handler = createCallbackHandler(defaultOptions);
    const mockRequest = {
      url: "http://localhost:3000/api/sso/callback",
      payload: {
        config: { serverURL: "http://localhost:3000" },
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers(),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("error=sso_missing_code_or_state");
  });

  it("should sanitize arbitrary IdP error codes to sso_provider_error", async () => {
    const handler = createCallbackHandler(defaultOptions);
    const mockRequest = {
      url: "http://localhost:3000/api/sso/callback?error=arbitrary_spoofed_message",
      payload: {
        config: { serverURL: "http://localhost:3000" },
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers(),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(
      "http://localhost:3000/admin/login?error=sso_provider_error",
    );
  });

  it("should redirect with sso_invalid_state if state cookie does not match or is tampered", async () => {
    const handler = createCallbackHandler(defaultOptions);
    const signedState = signState("state-123", secret);

    const mockRequest = {
      url: `http://localhost:3000/api/sso/callback?code=mock-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: { serverURL: "http://localhost:3000" },
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=different-state; ${COOKIE_VERIFIER_NAME}=verifier-123`,
      }),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("error=sso_invalid_state");
  });

  it("should redirect with sso_invalid_nonce if nonce cookie is missing", async () => {
    const handler = createCallbackHandler(defaultOptions);
    const signedState = signState("state-123", secret);

    const mockRequest = {
      url: `http://localhost:3000/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: { serverURL: "http://localhost:3000" },
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123`,
      }),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("error=sso_invalid_nonce");
  });

  it("should successfully authenticate existing user, execute hooks, create session sid, and set payload-token cookie", async () => {
    const handler = createCallbackHandler(defaultOptions);
    const signedState = signState("state-123", secret);
    const beforeLoginHook = vi.fn().mockImplementation(async ({ user }) => user);
    const afterLoginHook = vi.fn().mockImplementation(async ({ user }) => user);

    const mockUser = {
      id: "user-id-456",
      email: "user@example.com",
      role: "admin",
      sessions: [],
    };

    const updateOneMock = vi.fn().mockResolvedValue(undefined as never);

    const mockRequest = {
      url: `http://localhost:3000/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: {
          serverURL: "http://localhost:3000",
          cookiePrefix: "payload",
        },
        collections: createAuthCollectionsMock({
          beforeLogin: [beforeLoginHook],
          afterLogin: [afterLoginHook],
        }),
        db: {
          updateOne: updateOneMock,
        },
        find: vi.fn().mockResolvedValue({ docs: [mockUser] }),
        update: vi.fn().mockResolvedValue(mockUser),
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123; ${COOKIE_NONCE_NAME}=nonce-123`,
      }),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/admin");
    expect(beforeLoginHook).toHaveBeenCalledTimes(1);
    expect(afterLoginHook).toHaveBeenCalledTimes(1);

    expect(mockRequest.payload.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          oidcSub: "test-user-sub-123",
          authProvider: "oidc",
          _verified: true,
        }),
      }),
    );
    expect(updateOneMock).toHaveBeenCalledTimes(1);
    const sessionCallArguments = updateOneMock.mock.calls[0][0];
    expect(sessionCallArguments.data.sessions).toHaveLength(1);
    expect(sessionCallArguments.data.sessions[0].id).toBeDefined();

    const cookieHeaders = response.headers.getSetCookie();
    const tokenCookie = cookieHeaders.find((cookie) => cookie.startsWith("payload-token="));
    expect(tokenCookie).toBeDefined();
    expect(tokenCookie).toContain("Path=/");
    expect(resolveUserClaims).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedNonce: "nonce-123",
        jwksUri: "https://auth.example.com/.well-known/jwks.json",
      }),
    );
  });

  it("should forward typed OidcTokenError codes such as sso_token_expired", async () => {
    vi.mocked(resolveUserClaims).mockRejectedValueOnce(
      new OidcTokenError("sso_token_expired", "OIDC ID token has expired."),
    );

    const handler = createCallbackHandler(defaultOptions);
    const signedState = signState("state-123", secret);

    const mockRequest = {
      url: `http://localhost:3000/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: { serverURL: "http://localhost:3000" },
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123; ${COOKIE_NONCE_NAME}=nonce-123`,
      }),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("error=sso_token_expired");
  });

  it("should reject login with sso_domain_not_allowed when email domain is outside allowlist", async () => {
    vi.mocked(resolveUserClaims).mockResolvedValueOnce({
      sub: "user-domain",
      email: "user@untrusted.org",
      email_verified: true,
    });

    const handler = createCallbackHandler({
      ...defaultOptions,
      allowedEmailDomains: ["example.com"],
    });
    const signedState = signState("state-123", secret);

    const mockRequest = {
      url: `http://localhost:3000/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: { serverURL: "http://localhost:3000" },
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123; ${COOKIE_NONCE_NAME}=nonce-123`,
      }),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("error=sso_domain_not_allowed");
  });

  it("should refuse account takeover with sso_unverified_email if linking existing local account without verified email", async () => {
    vi.mocked(resolveUserClaims).mockResolvedValueOnce({
      sub: "attacker-sub",
      email: "admin@example.com",
      email_verified: false,
      iss: "https://auth.example.com",
      aud: "test-client-id",
    });

    const handler = createCallbackHandler(defaultOptions);
    const signedState = signState("state-123", secret);

    const mockRequest = {
      url: `http://localhost:3000/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: { serverURL: "http://localhost:3000" },
        find: vi.fn().mockResolvedValue({ docs: [] }),
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123; ${COOKIE_NONCE_NAME}=nonce-123`,
      }),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("error=sso_unverified_email");
  });

  it("should reject linking by email with sso_subject_mismatch if local user already has a different oidcSub", async () => {
    vi.mocked(resolveUserClaims).mockResolvedValueOnce({
      sub: "new-sub-999",
      email: "user@example.com",
      email_verified: true,
    });

    const findMock = vi
      .fn()
      .mockResolvedValueOnce({ docs: [] }) // No match by sub
      .mockResolvedValueOnce({
        docs: [{ id: "user-1", email: "user@example.com", oidcSub: "original-sub-111" }],
      });

    const handler = createCallbackHandler(defaultOptions);
    const signedState = signState("state-123", secret);

    const mockRequest = {
      url: `http://localhost:3000/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: { serverURL: "http://localhost:3000" },
        find: findMock,
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123; ${COOKIE_NONCE_NAME}=nonce-123`,
      }),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("error=sso_subject_mismatch");
  });

  it("should reject new user when autoCreateUser is false", async () => {
    const handler = createCallbackHandler({
      ...defaultOptions,
      autoCreateUser: false,
    });
    const signedState = signState("state-123", secret);

    const mockRequest = {
      url: `http://localhost:3000/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: { serverURL: "http://localhost:3000" },
        find: vi.fn().mockResolvedValue({ docs: [] }),
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123; ${COOKIE_NONCE_NAME}=nonce-123`,
      }),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("error=sso_user_not_authorized");
  });

  it("should fail closed (reject new user) when no role maps and no defaultRole is set", async () => {
    vi.mocked(resolveUserClaims).mockResolvedValueOnce({
      sub: "new-user-unmapped",
      email: "newuser@example.com",
      email_verified: true,
      groups: ["unknown-group"],
    });

    const handler = createCallbackHandler(defaultOptions);
    const signedState = signState("state-123", secret);
    const createMock = vi.fn();

    const mockRequest = {
      url: `http://localhost:3000/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: { serverURL: "http://localhost:3000" },
        find: vi.fn().mockResolvedValue({ docs: [] }),
        create: createMock,
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123; ${COOKIE_NONCE_NAME}=nonce-123`,
      }),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("error=sso_user_not_authorized");
    expect(createMock).not.toHaveBeenCalled();
  });

  it("should fail closed (reject existing user) when map is active without defaultRole and user is removed from all mapped groups", async () => {
    vi.mocked(resolveUserClaims).mockResolvedValueOnce({
      sub: "revoked-admin-sub",
      email: "revoked@example.com",
      email_verified: true,
      groups: ["unmapped-group"],
    });

    const handler = createCallbackHandler(defaultOptions);
    const signedState = signState("state-123", secret);
    const updateMock = vi.fn();

    const mockRequest = {
      url: `http://localhost:3000/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: { serverURL: "http://localhost:3000" },
        find: vi.fn().mockResolvedValue({
          docs: [
            {
              id: "existing-admin-1",
              email: "revoked@example.com",
              oidcSub: "revoked-admin-sub",
              role: "admin",
            },
          ],
        }),
        update: updateMock,
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123; ${COOKIE_NONCE_NAME}=nonce-123`,
      }),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("error=sso_user_not_authorized");
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("should provision new user when autoCreateUser is true and role resolves from group mapping", async () => {
    vi.mocked(resolveUserClaims).mockResolvedValueOnce({
      sub: "new-admin-sub",
      email: "newadmin@example.com",
      email_verified: true,
      name: "New Admin",
      groups: ["admins"],
    });

    const createdUser = {
      id: "new-user-1",
      email: "newadmin@example.com",
      role: "admin",
      sessions: [],
    };
    const createMock = vi.fn().mockResolvedValue(createdUser);
    const updateOneMock = vi.fn().mockResolvedValue(undefined as never);

    const handler = createCallbackHandler(defaultOptions);
    const signedState = signState("state-123", secret);

    const mockRequest = {
      url: `http://localhost:3000/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: { serverURL: "http://localhost:3000", cookiePrefix: "payload" },
        collections: createAuthCollectionsMock(),
        db: { updateOne: updateOneMock },
        find: vi.fn().mockResolvedValue({ docs: [] }),
        create: createMock,
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123; ${COOKIE_NONCE_NAME}=nonce-123`,
      }),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/admin");
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: "newadmin@example.com",
          oidcSub: "new-admin-sub",
          authProvider: "oidc",
          role: "admin",
          _verified: true,
        }),
      }),
    );
  });

  it("should reject locked local accounts with sso_account_locked", async () => {
    vi.mocked(resolveUserClaims).mockResolvedValueOnce({
      sub: "locked-sub-1",
      email: "locked@example.com",
      email_verified: true,
      groups: ["admins"],
    });

    const handler = createCallbackHandler(defaultOptions);
    const signedState = signState("state-123", secret);
    const updateMock = vi.fn();

    const mockRequest = {
      url: `http://localhost:3000/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: { serverURL: "http://localhost:3000" },
        find: vi.fn().mockResolvedValueOnce({
          docs: [
            {
              id: "locked-user-1",
              email: "locked@example.com",
              oidcSub: "locked-sub-1",
              role: "admin",
              lockUntil: new Date(Date.now() + 60_000).toISOString(),
            },
          ],
        }),
        update: updateMock,
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123; ${COOKIE_NONCE_NAME}=nonce-123`,
      }),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("error=sso_account_locked");
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("should generate distinct collision-free synthetic emails when email claim is absent", async () => {
    const createMock = vi
      .fn()
      .mockImplementation(async (arguments_: { data: { email: string } }) => ({
        id: "new-user-x",
        email: arguments_.data.email,
        role: "admin",
        sessions: [],
      }));
    const updateOneMock = vi.fn().mockResolvedValue(undefined as never);
    const handler = createCallbackHandler(defaultOptions);
    const signedState = signState("state-123", secret);

    for (const sub of ["user+one", "user/one"]) {
      vi.mocked(resolveUserClaims).mockResolvedValueOnce({
        sub,
        groups: ["admins"],
      });

      const mockRequest = {
        url: `http://localhost:3000/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
        payload: {
          config: { serverURL: "http://localhost:3000", cookiePrefix: "payload" },
          collections: createAuthCollectionsMock(),
          db: { updateOne: updateOneMock },
          find: vi.fn().mockResolvedValue({ docs: [] }),
          create: createMock,
          logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
          secret,
        },
        headers: new Headers({
          cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123; ${COOKIE_NONCE_NAME}=nonce-123`,
        }),
      } as unknown as PayloadRequest;

      const response = await handler(mockRequest);
      expect(response.status).toBe(302);
      expect(response.headers.get("Location")).toBe("/admin");
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    }

    const firstEmail = createMock.mock.calls[0]?.[0]?.data?.email as string;
    const secondEmail = createMock.mock.calls[1]?.[0]?.data?.email as string;
    expect(firstEmail).toMatch(/^user_one-[0-9a-f]{8}@sso\.local$/);
    expect(secondEmail).toMatch(/^user_one-[0-9a-f]{8}@sso\.local$/);
    expect(firstEmail).not.toBe(secondEmail);
  });

  it("should run beforeLogin hooks before creating a session and reset loginAttempts for existing users", async () => {
    vi.mocked(resolveUserClaims).mockResolvedValueOnce({
      sub: "existing-sub-1",
      email: "admin@example.com",
      email_verified: true,
      groups: ["admins"],
    });

    const existingUser = {
      id: "user-1",
      email: "admin@example.com",
      oidcSub: "existing-sub-1",
      role: "admin",
      loginAttempts: 3,
      sessions: [],
    };
    const updateMock = vi.fn().mockResolvedValue(existingUser);
    const updateOneMock = vi.fn();

    const beforeLoginReject = vi.fn().mockRejectedValue(new Error("Blocked by beforeLogin"));

    const handler = createCallbackHandler(defaultOptions);
    const signedState = signState("state-123", secret);

    const mockRequest = {
      url: `http://localhost:3000/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: { serverURL: "http://localhost:3000", cookiePrefix: "payload" },
        collections: createAuthCollectionsMock({ beforeLogin: [beforeLoginReject] }),
        db: { updateOne: updateOneMock },
        find: vi.fn().mockResolvedValue({ docs: [existingUser] }),
        update: updateMock,
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123; ${COOKIE_NONCE_NAME}=nonce-123`,
      }),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("error=sso_callback_failed");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(beforeLoginReject).toHaveBeenCalledTimes(1);
    expect(updateOneMock).not.toHaveBeenCalled();
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          loginAttempts: 0,
        }),
      }),
    );
  });

  it("should decode percent-encoded returnTo cookie and generate a strong password on autoCreateUser", async () => {
    vi.mocked(resolveUserClaims).mockResolvedValueOnce({
      sub: "new-sub-999",
      email: "newuser@example.com",
      email_verified: true,
      name: "New User",
      groups: ["admins"],
    });

    const createdUser = {
      id: "new-user-1",
      email: "newuser@example.com",
      oidcSub: "new-sub-999",
      role: "admin",
      sessions: [],
    };
    const createMock = vi.fn().mockResolvedValue(createdUser);
    const updateOneMock = vi.fn().mockResolvedValue(createdUser);

    const handler = createCallbackHandler(defaultOptions);
    const signedState = signState("state-return-to", secret);
    const encodedReturnTo = encodeURIComponent("/admin/collections/posts?page=2");

    const mockRequest = {
      url: `http://localhost:3000/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: { serverURL: "http://localhost:3000", cookiePrefix: "payload" },
        collections: createAuthCollectionsMock(),
        db: { updateOne: updateOneMock },
        find: vi.fn().mockResolvedValue({ docs: [] }),
        create: createMock,
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123; ${COOKIE_NONCE_NAME}=nonce-123; ${COOKIE_RETURN_TO_NAME}=${encodedReturnTo}`,
      }),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/admin/collections/posts?page=2");

    expect(createMock).toHaveBeenCalledTimes(1);
    expect(createMock.mock.calls[0][0].context).toEqual({ skipPasswordPolicy: true });
    const provisionedPassword = createMock.mock.calls[0][0].data.password as string;
    expect(provisionedPassword.length).toBe(32);
    expect(/[a-z]/.test(provisionedPassword)).toBe(true);
    expect(/[A-Z]/.test(provisionedPassword)).toBe(true);
    expect(/\d/.test(provisionedPassword)).toBe(true);
    expect(/[^A-Za-z0-9]/.test(provisionedPassword)).toBe(true);
    expect(/(.)\1\1/.test(provisionedPassword)).toBe(false);
  });

  it("should omit password when auth.disableLocalStrategy is true on autoCreateUser", async () => {
    vi.mocked(resolveUserClaims).mockResolvedValueOnce({
      sub: "sso-only-sub",
      email: "ssoonly@example.com",
      email_verified: true,
      groups: ["admins"],
    });

    const createdUser = {
      id: "sso-only-user",
      email: "ssoonly@example.com",
      oidcSub: "sso-only-sub",
      role: "admin",
      sessions: [],
    };
    const createMock = vi.fn().mockResolvedValue(createdUser);
    const collections = createAuthCollectionsMock();
    (collections.users.config.auth as Record<string, unknown>).disableLocalStrategy = true;

    const handler = createCallbackHandler(defaultOptions);
    const signedState = signState("state-sso-only", secret);

    const mockRequest = {
      url: `http://localhost:3000/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: { serverURL: "http://localhost:3000", cookiePrefix: "payload" },
        collections,
        db: { updateOne: vi.fn().mockResolvedValue(createdUser) },
        find: vi.fn().mockResolvedValue({ docs: [] }),
        create: createMock,
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123; ${COOKIE_NONCE_NAME}=nonce-123`,
      }),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(createMock.mock.calls[0][0].data).not.toHaveProperty("password");
  });

  it("should respect custom config.routes.admin and config.routes.api", async () => {
    const handler = createCallbackHandler(defaultOptions);
    const mockRequest = {
      url: "http://localhost:3000/cms-api/sso/callback",
      payload: {
        config: {
          serverURL: "http://localhost:3000",
          routes: { admin: "/backoffice", api: "/cms-api" },
        },
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers(),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(
      "http://localhost:3000/backoffice/login?error=sso_missing_code_or_state",
    );
  });

  it("should support mapUserClaims and requireVerifiedEmail: false", async () => {
    vi.mocked(resolveUserClaims).mockResolvedValueOnce({
      sub: "entra-sub-1",
      email: "corp@example.com",
      name: "Corp User",
      department: "Engineering",
      groups: ["admins"],
    });

    const createdUser = {
      id: "corp-user-1",
      email: "corp@example.com",
      oidcSub: "entra-sub-1",
      department: "Engineering",
      role: "admin",
      sessions: [],
    };
    const createMock = vi.fn().mockResolvedValue(createdUser);

    const handler = createCallbackHandler({
      ...defaultOptions,
      requireVerifiedEmail: false,
      mapUserClaims: ({ claims }) => ({
        department: typeof claims.department === "string" ? claims.department : "General",
      }),
    });
    const signedState = signState("state-entra", secret);

    const mockRequest = {
      url: `http://localhost:3000/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: { serverURL: "http://localhost:3000", cookiePrefix: "payload" },
        collections: createAuthCollectionsMock(),
        db: { updateOne: vi.fn().mockResolvedValue(createdUser) },
        find: vi.fn().mockResolvedValue({ docs: [] }),
        create: createMock,
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123; ${COOKIE_NONCE_NAME}=nonce-123`,
      }),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          department: "Engineering",
        }),
      }),
    );
  });

  it("should block session issuance when collection auth.verify is enabled and user._verified is not true", async () => {
    vi.mocked(resolveUserClaims).mockResolvedValueOnce({
      sub: "unverified-entra-sub",
      email: "unverified@example.com",
      groups: ["admins"],
    });

    const unverifiedUser = {
      id: "unverified-1",
      email: "unverified@example.com",
      oidcSub: "unverified-entra-sub",
      role: "admin",
      _verified: false,
      sessions: [],
    };
    const collections = createAuthCollectionsMock();
    (collections.users.config.auth as Record<string, unknown>).verify = true;

    const handler = createCallbackHandler({
      ...defaultOptions,
      requireVerifiedEmail: false,
    });
    const signedState = signState("state-verify", secret);

    const mockRequest = {
      url: `http://localhost:3000/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: { serverURL: "http://localhost:3000", cookiePrefix: "payload" },
        collections,
        db: { updateOne: vi.fn() },
        find: vi.fn().mockResolvedValue({ docs: [unverifiedUser] }),
        update: vi.fn().mockResolvedValue(unverifiedUser),
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123; ${COOKIE_NONCE_NAME}=nonce-123`,
      }),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("error=sso_unverified_email");
    expect(mockRequest.payload.update).not.toHaveBeenCalled();
  });

  it("should not auto-create an unverified user when collection auth.verify is enabled (SEC-03 / SEC-06)", async () => {
    vi.mocked(resolveUserClaims).mockResolvedValueOnce({
      sub: "new-unverified-sub",
      email: "new-unverified@example.com",
      email_verified: "false" as unknown as boolean,
      groups: ["admins"],
    });

    const collections = createAuthCollectionsMock();
    (collections.users.config.auth as Record<string, unknown>).verify = true;

    const handler = createCallbackHandler({
      ...defaultOptions,
      autoCreateUser: true,
      requireVerifiedEmail: false,
    });
    const signedState = signState("state-verify-create", secret);

    const mockCreate = vi.fn();
    const mockRequest = {
      url: `http://localhost:3000/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: { serverURL: "http://localhost:3000", cookiePrefix: "payload" },
        collections,
        db: { updateOne: vi.fn() },
        find: vi.fn().mockResolvedValue({ docs: [] }),
        create: mockCreate,
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123; ${COOKIE_NONCE_NAME}=nonce-123`,
      }),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("error=sso_unverified_email");
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("should require __Host- prefixed temporary cookies on HTTPS deployments", async () => {
    const handler = createCallbackHandler(defaultOptions);
    const signedState = signState("state-https", secret);

    const unprefixedRequest = {
      url: `https://cms.example.com/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: { serverURL: "https://cms.example.com" },
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123; ${COOKIE_NONCE_NAME}=nonce-123`,
      }),
    } as unknown as PayloadRequest;

    const rejected = await handler(unprefixedRequest);
    expect(rejected.status).toBe(302);
    expect(rejected.headers.get("Location")).toContain("error=sso_invalid_state");
  });

  it("should forward allowedAlgorithms and log verified id_token algorithm", async () => {
    const mockDebug = vi.fn();
    vi.mocked(resolveUserClaims).mockImplementationOnce(async (parameters) => {
      parameters.onIdTokenVerified?.({ alg: "ML-DSA-65", kid: "pqc-key-1" });
      return {
        sub: "pqc-sub-1",
        email: "pqc@example.com",
        email_verified: true,
        iss: "https://auth.example.com",
        aud: "test-client-id",
        groups: ["admins"],
      };
    });

    const handler = createCallbackHandler({
      ...defaultOptions,
      allowedAlgorithms: ["ML-DSA-65", "ML-DSA-87"],
    });
    const signedState = signState("state-pqc", secret);

    const mockRequest = {
      url: `http://localhost:3000/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: { serverURL: "http://localhost:3000", cookiePrefix: "payload" },
        collections: createAuthCollectionsMock(),
        db: { updateOne: vi.fn() },
        find: vi.fn().mockResolvedValue({
          docs: [{ id: "u-1", email: "pqc@example.com", oidcSub: "pqc-sub-1", role: "admin" }],
        }),
        update: vi
          .fn()
          .mockResolvedValue({ id: "u-1", email: "pqc@example.com", oidcSub: "pqc-sub-1" }),
        logger: { debug: mockDebug, warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123; ${COOKIE_NONCE_NAME}=nonce-123`,
      }),
    } as unknown as PayloadRequest;

    await handler(mockRequest);

    expect(resolveUserClaims).toHaveBeenCalledWith(
      expect.objectContaining({
        allowedAlgorithms: ["ML-DSA-65", "ML-DSA-87"],
      }),
    );
    expect(mockDebug).toHaveBeenCalledWith(
      expect.objectContaining({
        msg: "OIDC claims resolved",
        idTokenAlg: "ML-DSA-65",
        idTokenKid: "pqc-key-1",
      }),
    );
  });

  it("should sign and verify state using explicit stateSigningSecret", async () => {
    const customStateSecret = "dedicated-oidc-state-secret-key";
    const handler = createCallbackHandler({
      ...defaultOptions,
      stateSigningSecret: customStateSecret,
    });
    const signedState = signState("state-custom", secret, customStateSecret);

    const mockRequest = {
      url: `http://localhost:3000/api/sso/callback?code=valid-code&state=${encodeURIComponent(signedState)}`,
      payload: {
        config: { serverURL: "http://localhost:3000", cookiePrefix: "payload" },
        collections: createAuthCollectionsMock(),
        db: { updateOne: vi.fn() },
        find: vi.fn().mockResolvedValue({
          docs: [{ id: "u-1", email: "user@example.com", oidcSub: "sub-123", role: "admin" }],
        }),
        update: vi
          .fn()
          .mockResolvedValue({ id: "u-1", email: "user@example.com", oidcSub: "sub-123" }),
        logger: { debug: vi.fn(), warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
      headers: new Headers({
        cookie: `${COOKIE_STATE_NAME}=${encodeURIComponent(signedState)}; ${COOKIE_VERIFIER_NAME}=verifier-123; ${COOKIE_NONCE_NAME}=nonce-123`,
      }),
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/admin");
  });
});
