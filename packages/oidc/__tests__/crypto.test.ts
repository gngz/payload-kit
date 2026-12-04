import crypto from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  base64UrlEncode,
  generatePkcePair,
  generateRandomString,
  isSafeReturnToUrl,
  isValidState,
  serializeCookie,
  signState,
} from "../src/lib/crypto";
import { sanitizeReturnToUrl } from "../src/lib/url";

describe("OIDC Crypto Utilities", () => {
  describe("base64UrlEncode", () => {
    it("should encode buffers without +, /, or = padding", () => {
      const input = Buffer.from([251, 255, 254]);
      const encoded = base64UrlEncode(input);
      expect(encoded).not.toContain("+");
      expect(encoded).not.toContain("/");
      expect(encoded).not.toContain("=");
    });

    it("should handle utf-8 string input correctly", () => {
      const encoded = base64UrlEncode("PayloadKit OIDC");
      expect(typeof encoded).toBe("string");
      expect(encoded.length).toBeGreaterThan(0);
    });
  });

  describe("generateRandomString", () => {
    it("should generate cryptographically strong random strings", () => {
      const string1 = generateRandomString(32);
      const string2 = generateRandomString(32);

      expect(string1).not.toBe(string2);
      expect(string1.length).toBeGreaterThan(32);
    });
  });

  describe("generatePkcePair", () => {
    it("should generate a valid RFC 7636 PKCE pair", () => {
      const pkce = generatePkcePair();

      expect(pkce.codeChallengeMethod).toBe("S256");
      expect(pkce.codeVerifier.length).toBeGreaterThanOrEqual(43);
      expect(pkce.codeVerifier.length).toBeLessThanOrEqual(128);

      const expectedChallenge = base64UrlEncode(
        crypto.createHash("sha256").update(pkce.codeVerifier).digest(),
      );
      expect(pkce.codeChallenge).toBe(expectedChallenge);
    });
  });

  describe("signState and verifyState", () => {
    // nosemgrep: ajinabraham.njsscan.generic.hardcoded_secrets.node_secret
    const secret = "super-secret-cryptographic-key-123456";

    it("should sign state and verify valid signature", () => {
      const state = generateRandomString(32);
      const signed = signState(state, secret);

      expect(signed).toContain(".");
      expect(isValidState(signed, secret)).toBe(true);
    });

    it("should reject tampered state content", () => {
      const state = generateRandomString(32);
      const signed = signState(state, secret);
      const tampered = `tampered_${signed}`;

      expect(isValidState(tampered, secret)).toBe(false);
    });

    it("should reject verification with a different secret", () => {
      const state = generateRandomString(32);
      const signed = signState(state, secret);

      expect(isValidState(signed, "different-wrong-secret")).toBe(false);
    });

    it("should reject malformed state strings", () => {
      expect(isValidState("", secret)).toBe(false);
      expect(isValidState("no-dot-here", secret)).toBe(false);
      expect(isValidState("too.many.dots.here", secret)).toBe(false);
      expect(isValidState(`state.${"z".repeat(128)}`, secret)).toBe(false);
      expect(isValidState("state.deadbeef", secret)).toBe(false);
    });

    it("should derive a distinct 512-bit HMAC-SHA512 key and support explicit stateSigningSecret", () => {
      const state = generateRandomString(32);
      const derivedSigned = signState(state, secret);
      const explicitSigned = signState(state, secret, "dedicated-oidc-state-signing-secret");

      expect(derivedSigned.split(".", 2)[1]).toHaveLength(128);
      expect(explicitSigned.split(".", 2)[1]).toHaveLength(128);
      expect(explicitSigned).not.toBe(derivedSigned);

      expect(isValidState(explicitSigned, secret, "dedicated-oidc-state-signing-secret")).toBe(
        true,
      );
      expect(isValidState(explicitSigned, secret)).toBe(false);
      expect(isValidState(derivedSigned, secret, "dedicated-oidc-state-signing-secret")).toBe(
        false,
      );
    });

    it("should reject empty or whitespace-only stateSigningSecret without falling back", () => {
      const state = generateRandomString(32);
      expect(() => signState(state, secret, "")).toThrow();
      expect(() => signState(state, secret, " ".repeat(3))).toThrow();
    });
  });

  describe("serializeCookie", () => {
    it("should serialize standard cookie with security directives", () => {
      const cookie = serializeCookie("test_name", "test_value", {
        maxAge: 3600,
        path: "/",
        httpOnly: true,
        secure: true,
        sameSite: "Lax",
      });

      expect(cookie).toContain("test_name=test_value");
      expect(cookie).toContain("Max-Age=3600");
      expect(cookie).toContain("Path=/");
      expect(cookie).toContain("HttpOnly");
      expect(cookie).toContain("Secure");
      expect(cookie).toContain("SameSite=Lax");
    });
  });

  describe("isSafeReturnToUrl", () => {
    it("should accept safe internal relative paths including query parameters", () => {
      expect(isSafeReturnToUrl("/admin")).toBe(true);
      expect(isSafeReturnToUrl("/admin/collections/users")).toBe(true);
      expect(isSafeReturnToUrl("/pt/dashboard")).toBe(true);
      expect(isSafeReturnToUrl("/admin/orders?since=2026-01-01T10:00:00Z")).toBe(true);
    });

    it("should reject open redirect attempts and malformed paths", () => {
      expect(isSafeReturnToUrl("https://evil.com")).toBe(false);
      expect(isSafeReturnToUrl("https://evil.com")).toBe(false);
      expect(isSafeReturnToUrl("//evil.com")).toBe(false);
      expect(isSafeReturnToUrl("///evil.com")).toBe(false);
      expect(isSafeReturnToUrl(String.raw`/\evil.com`)).toBe(false);
      expect(isSafeReturnToUrl(String.raw`/path\with\backslashes`)).toBe(false);
      expect(isSafeReturnToUrl("/admin\r\nLocation: https://evil.com")).toBe(false);
      expect(isSafeReturnToUrl("javascript:alert(1)")).toBe(false);
      expect(isSafeReturnToUrl("/admin/login")).toBe(false);
      expect(isSafeReturnToUrl("/admin/login?next=/admin")).toBe(false);
      expect(isSafeReturnToUrl()).toBe(false);
      expect(isSafeReturnToUrl(null)).toBe(false);
      expect(isSafeReturnToUrl(123)).toBe(false);
    });
  });

  describe("sanitizeReturnToUrl", () => {
    it("should preserve safe paths and fall back to /admin for unsafe paths", () => {
      expect(sanitizeReturnToUrl("/admin/collections/orders")).toBe("/admin/collections/orders");
      expect(sanitizeReturnToUrl("//evil.com")).toBe("/admin");
      expect(sanitizeReturnToUrl()).toBe("/admin");
    });
  });
});
