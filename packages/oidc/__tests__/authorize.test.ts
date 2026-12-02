// @vitest-environment node
import type { PayloadRequest } from "payload";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  COOKIE_NONCE_NAME,
  COOKIE_RETURN_TO_NAME,
  COOKIE_STATE_NAME,
  COOKIE_VERIFIER_NAME,
} from "../src/constants";
import { createAuthorizeHandler } from "../src/endpoints/authorize";

vi.mock("../src/lib/discovery", () => ({
  getOidcDiscovery: vi.fn().mockResolvedValue({
    issuer: "https://auth.example.com",
    authorization_endpoint: "https://auth.example.com/oauth/authorize",
    token_endpoint: "https://auth.example.com/oauth/token",
    jwks_uri: "https://auth.example.com/.well-known/jwks.json",
  }),
}));

describe("OIDC createAuthorizeHandler", () => {
  // nosemgrep: ajinabraham.njsscan.generic.hardcoded_secrets.node_secret
  const secret = "test-secret-12345678901234567890";
  const defaultOptions = {
    issuer: "https://auth.example.com",
    clientId: "test-client-id",
    enableAdminSettingsGlobal: true,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should redirect to IdP authorization endpoint with PKCE, state, nonce, and HttpOnly cookies", async () => {
    const handler = createAuthorizeHandler(defaultOptions);
    const mockRequest = {
      url: "https://cms.example.com/api/sso/authorize?returnTo=/admin/collections/users",
      payload: {
        config: { serverURL: "https://cms.example.com" },
        findGlobal: vi.fn().mockResolvedValue({ enabled: true }),
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);

    const location = response.headers.get("Location");
    expect(location).toBeTruthy();

    const redirectUrl = new URL(location as string);
    expect(redirectUrl.origin + redirectUrl.pathname).toBe(
      "https://auth.example.com/oauth/authorize",
    );
    expect(redirectUrl.searchParams.get("response_type")).toBe("code");
    expect(redirectUrl.searchParams.get("client_id")).toBe("test-client-id");
    expect(redirectUrl.searchParams.get("redirect_uri")).toBe(
      "https://cms.example.com/api/sso/callback",
    );
    expect(redirectUrl.searchParams.get("code_challenge_method")).toBe("S256");
    expect(redirectUrl.searchParams.get("code_challenge")).toBeTruthy();
    expect(redirectUrl.searchParams.get("state")).toContain(".");
    expect(redirectUrl.searchParams.get("nonce")).toBeTruthy();

    const cookies = response.headers.getSetCookie();
    expect(
      cookies.some(
        (c) =>
          c.startsWith(`__Host-${COOKIE_STATE_NAME}=`) &&
          c.includes("HttpOnly") &&
          c.includes("Secure"),
      ),
    ).toBe(true);
    expect(
      cookies.some(
        (c) =>
          c.startsWith(`__Host-${COOKIE_VERIFIER_NAME}=`) &&
          c.includes("HttpOnly") &&
          c.includes("Secure"),
      ),
    ).toBe(true);
    expect(
      cookies.some(
        (c) =>
          c.startsWith(`__Host-${COOKIE_NONCE_NAME}=`) &&
          c.includes("HttpOnly") &&
          c.includes("Secure"),
      ),
    ).toBe(true);
    expect(
      cookies.some(
        (c) =>
          c.startsWith(`__Host-${COOKIE_RETURN_TO_NAME}=`) &&
          c.includes(encodeURIComponent("/admin/collections/users")),
      ),
    ).toBe(true);
  });

  it("should sanitize unsafe returnTo open redirect parameters to /admin", async () => {
    const handler = createAuthorizeHandler(defaultOptions);
    const mockRequest = {
      url: "https://cms.example.com/api/sso/authorize?returnTo=//evil.com",
      payload: {
        config: { serverURL: "https://cms.example.com" },
        findGlobal: vi.fn().mockResolvedValue({ enabled: true }),
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    const cookies = response.headers.getSetCookie();
    const returnToCookie = cookies.find((c) => c.startsWith(`__Host-${COOKIE_RETURN_TO_NAME}=`));
    expect(returnToCookie).toContain(
      `__Host-${COOKIE_RETURN_TO_NAME}=${encodeURIComponent("/admin")}`,
    );
  });

  it("should redirect with sso_disabled when sso-settings global disables SSO", async () => {
    const handler = createAuthorizeHandler(defaultOptions);
    const mockRequest = {
      url: "https://cms.example.com/api/sso/authorize",
      payload: {
        config: { serverURL: "https://cms.example.com" },
        findGlobal: vi.fn().mockResolvedValue({ enabled: false }),
        logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
        secret,
      },
    } as unknown as PayloadRequest;

    const response = await handler(mockRequest);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(
      "https://cms.example.com/admin/login?error=sso_disabled",
    );
  });
});
