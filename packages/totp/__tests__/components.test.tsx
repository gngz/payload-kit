import { beforeEach, describe, expect, it, vi } from "vitest";

import { COOKIE_VERIFIED_MFA_NAME, signToken } from "../src";
import { TotpGuardServer } from "../src/rsc";

const mockCookieMap = new Map<string, string>();
const mockRedirect = vi.fn((target: string) => {
  throw new Error(`REDIRECT:${target}`);
});

vi.mock("@payloadcms/ui", () => ({
  Banner: () => null,
  Button: () => null,
  useTranslation: () => ({ i18n: { language: "en" } }),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) => {
      const value = mockCookieMap.get(name);
      return value === undefined ? undefined : { value };
    },
  })),
}));

vi.mock("next/navigation", () => ({
  redirect: (target: string) => mockRedirect(target),
}));

const SECRET = "guard-test-payload-secret-1234567890";

function createMockPayload(userRecord: Record<string, unknown>) {
  return {
    secret: SECRET,
    config: { serverURL: "https://example.com", routes: { admin: "/admin", api: "/api" } },
    findByID: vi.fn(async () => userRecord),
  } as never;
}

describe("TotpGuardServer", () => {
  beforeEach(() => {
    mockCookieMap.clear();
    mockRedirect.mockClear();
  });

  it("redirects to /admin/totp-verify when TOTP is enabled and cookie is missing", async () => {
    const payload = createMockPayload({
      id: "u1",
      email: "alice@example.com",
      totpEnabled: true,
    });

    await expect(
      TotpGuardServer({
        payload,
        user: { id: "u1", collection: "users", _sid: "s1" },
        userCollectionSlug: "users",
        skipForOidc: true,
      }),
    ).rejects.toThrow("REDIRECT:/admin/totp-verify");
  });

  it("does not accept unprefixed cookie fallback on HTTPS", async () => {
    const token = signToken(
      { userId: "u1", collection: "users", sid: "s1", exp: Math.floor(Date.now() / 1000) + 300 },
      SECRET,
    );
    mockCookieMap.set(COOKIE_VERIFIED_MFA_NAME, token);

    const payload = createMockPayload({
      id: "u1",
      email: "alice@example.com",
      totpEnabled: true,
    });

    await expect(
      TotpGuardServer({
        payload,
        user: { id: "u1", collection: "users", _sid: "s1" },
        userCollectionSlug: "users",
      }),
    ).rejects.toThrow("REDIRECT:/admin/totp-verify");
  });

  it("allows verified __Host- cookie and skips OIDC users when skipForOidc is true", async () => {
    const token = signToken(
      { userId: "u1", collection: "users", sid: "s1", exp: Math.floor(Date.now() / 1000) + 300 },
      SECRET,
    );
    mockCookieMap.set(`__Host-${COOKIE_VERIFIED_MFA_NAME}`, token);

    const payload = createMockPayload({
      id: "u1",
      email: "alice@example.com",
      totpEnabled: true,
    });

    await expect(
      TotpGuardServer({
        payload,
        user: { id: "u1", collection: "users", _sid: "s1" },
        userCollectionSlug: "users",
      }),
    ).resolves.toBeDefined();

    mockCookieMap.clear();
    const oidcPayload = createMockPayload({
      id: "u2",
      email: "bob@example.com",
      totpEnabled: true,
      authProvider: "oidc",
    });

    await expect(
      TotpGuardServer({
        payload: oidcPayload,
        user: { id: "u2", collection: "users" },
        userCollectionSlug: "users",
        skipForOidc: true,
      }),
    ).resolves.toBeDefined();
  });

  it("redirects to /admin/totp-setup when enforce is true and TOTP is disabled", async () => {
    const payload = createMockPayload({
      id: "u1",
      email: "alice@example.com",
      totpEnabled: false,
    });

    await expect(
      TotpGuardServer({
        payload,
        user: { id: "u1", collection: "users" },
        userCollectionSlug: "users",
        enforce: true,
      }),
    ).rejects.toThrow("REDIRECT:/admin/totp-setup");
  });
});
