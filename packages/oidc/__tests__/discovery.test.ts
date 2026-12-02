import { afterEach, describe, expect, it, vi } from "vitest";

import { clearDiscoveryCache, getOidcDiscovery, normalizeIssuerUrl } from "../src/lib/discovery";

describe("OIDC Discovery", () => {
  afterEach(() => {
    clearDiscoveryCache();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe("normalizeIssuerUrl", () => {
    it("should remove trailing slashes and whitespace", () => {
      expect(normalizeIssuerUrl("https://id.example.com/")).toBe("https://id.example.com");
      expect(normalizeIssuerUrl("  https://id.example.com/// ")).toBe("https://id.example.com");
    });
  });

  describe("getOidcDiscovery", () => {
    it("should successfully fetch and return discovery document", async () => {
      const mockDocument = {
        issuer: "https://id.example.com",
        authorization_endpoint: "https://id.example.com/oauth/authorize",
        token_endpoint: "https://id.example.com/oauth/token",
        userinfo_endpoint: "https://id.example.com/oauth/userinfo",
        jwks_uri: "https://id.example.com/.well-known/jwks.json",
      };

      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => mockDocument,
        } as Response),
      );

      const discovery = await getOidcDiscovery("https://id.example.com");

      expect(discovery).toEqual(mockDocument);
      expect(fetch).toHaveBeenCalledWith(
        "https://id.example.com/.well-known/openid-configuration",
        expect.objectContaining({ method: "GET", redirect: "error" }),
      );
    });

    it("should throw error if discovery endpoint returns HTTP error", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: false,
          status: 404,
          statusText: "Not Found",
        } as Response),
      );

      await expect(getOidcDiscovery("https://id.example.com")).rejects.toThrow(
        "failed with HTTP 404",
      );
    });

    it("should throw error if missing mandatory endpoints", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({
            issuer: "https://id.example.com",
          }),
        } as Response),
      );

      await expect(getOidcDiscovery("https://id.example.com")).rejects.toThrow(
        "missing mandatory 'authorization_endpoint' or 'token_endpoint'",
      );
    });

    it("should reject discovery document missing mandatory issuer", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({
            authorization_endpoint: "https://id.example.com/oauth/authorize",
            token_endpoint: "https://id.example.com/oauth/token",
          }),
        } as Response),
      );

      await expect(getOidcDiscovery("https://id.example.com")).rejects.toThrow(
        "missing mandatory 'issuer'",
      );
    });

    it("should reject discovery document whose issuer does not match requested issuer", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({
            issuer: "https://evil.example.com",
            authorization_endpoint: "https://id.example.com/oauth/authorize",
            token_endpoint: "https://id.example.com/oauth/token",
          }),
        } as Response),
      );

      await expect(getOidcDiscovery("https://id.example.com")).rejects.toThrow("issuer mismatch");
    });

    it("should reject non-HTTPS discovery endpoints in production", async () => {
      vi.stubEnv("NODE_ENV", "production");

      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({
            issuer: "https://id.example.com",
            authorization_endpoint: "https://id.example.com/oauth/authorize",

            token_endpoint: "http://internal.local/oauth/token",
          }),
        } as Response),
      );

      await expect(getOidcDiscovery("https://id.example.com")).rejects.toThrow(
        "require HTTPS in production",
      );
    });

    it("should reject malformed issuer URLs cleanly", async () => {
      await expect(getOidcDiscovery("not-a-valid-url")).rejects.toThrow("Invalid OIDC issuer URL");
    });

    it("should reject unsupported URL protocols even outside production", async () => {
      await expect(getOidcDiscovery("file:///etc/passwd")).rejects.toThrow(
        "Unsupported OIDC 'issuer' URL protocol",
      );
      await expect(getOidcDiscovery("ftp://id.example.com")).rejects.toThrow(
        "Unsupported OIDC 'issuer' URL protocol",
      );
    });

    it("should accept uppercase HTTPS scheme in production", async () => {
      vi.stubEnv("NODE_ENV", "production");

      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({
            issuer: "https://id.example.com",
            authorization_endpoint: "https://id.example.com/oauth/authorize",
            token_endpoint: "https://id.example.com/oauth/token",
          }),
        } as Response),
      );

      const discovery = await getOidcDiscovery("HTTPS://id.example.com");
      expect(discovery.issuer).toBe("https://id.example.com");
    });

    it("should reject non-object discovery JSON payloads", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ["unexpected-array"],
        } as Response),
      );

      await expect(getOidcDiscovery("https://id.example.com")).rejects.toThrow(
        "non-object JSON payload",
      );
    });
  });
});
