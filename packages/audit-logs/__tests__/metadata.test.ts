import type { PayloadRequest } from "payload";
import { describe, expect, it } from "vitest";

import { clientIpResolvers, normalizeClientIp } from "../src/utils/client-ip";
import { extractRequestMetadata } from "../src/utils/metadata";

function createRequest(headers: Record<string, string>): PayloadRequest {
  const normalized: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    normalized[key.toLowerCase()] = value;
  }

  return {
    headers: {
      get: (name: string) => normalized[name.toLowerCase()] ?? null,
    },
  } as unknown as PayloadRequest;
}

describe("normalizeClientIp", () => {
  it("accepts valid IPv4 and IPv6 addresses and unwraps ports/brackets", () => {
    expect(normalizeClientIp("203.0.113.195")).toBe("203.0.113.195");
    expect(normalizeClientIp("192.0.2.1:54321")).toBe("192.0.2.1");
    expect(normalizeClientIp("2001:db8::1")).toBe("2001:db8::1");
    expect(normalizeClientIp("[2001:db8::1]:443")).toBe("2001:db8::1");
    expect(normalizeClientIp("[::1]")).toBe("::1");
    expect(normalizeClientIp("::ffff:192.0.2.128")).toBe("::ffff:192.0.2.128");
  });

  it("rejects non-IP strings, forged payloads, and overly long values", () => {
    expect(normalizeClientIp(undefined)).toBeUndefined();
    expect(normalizeClientIp("")).toBeUndefined();
    expect(normalizeClientIp("not-an-ip")).toBeUndefined();
    expect(normalizeClientIp("127.0.0.1\r\nX-Evil: 1")).toBeUndefined();
    expect(normalizeClientIp("1".repeat(60))).toBeUndefined();
    expect(normalizeClientIp("[invalid")).toBeUndefined();
  });
});

describe("extractRequestMetadata", () => {
  it("should return empty object if req is missing", () => {
    expect(extractRequestMetadata()).toEqual({});
  });

  it("should ignore cf-connecting-ip by default", () => {
    const mockRequest = createRequest({
      "cf-connecting-ip": "198.51.100.77",
      "x-forwarded-for": "203.0.113.195, 70.41.3.18",
    });

    const metadata = extractRequestMetadata(mockRequest);

    expect(metadata.ip).toBe("203.0.113.195");
  });

  it("should extract IP from x-forwarded-for header", () => {
    const mockRequest = createRequest({
      "x-forwarded-for": "203.0.113.195, 70.41.3.18",
      "user-agent": "Mozilla/5.0 (Macintosh)",
    });

    const metadata = extractRequestMetadata(mockRequest);

    expect(metadata.ip).toBe("203.0.113.195");
    expect(metadata.userAgent).toBe("Mozilla/5.0 (Macintosh)");
  });

  it("should fallback to x-real-ip if x-forwarded-for is missing", () => {
    const mockRequest = createRequest({
      "x-real-ip": "198.51.100.4",
    });

    const metadata = extractRequestMetadata(mockRequest);

    expect(metadata.ip).toBe("198.51.100.4");
  });

  it("should support a custom resolveClientIp callback", () => {
    const mockRequest = createRequest({
      "cf-connecting-ip": "198.51.100.77",
      "x-forwarded-for": "203.0.113.195, 70.41.3.18",
    });

    const metadata = extractRequestMetadata(mockRequest, {
      resolveClientIp: (req) => req.headers?.get("cf-connecting-ip") ?? undefined,
    });

    expect(metadata.ip).toBe("198.51.100.77");
  });

  it("should validate and discard forged or non-IP values from both default headers and custom resolver", () => {
    const mockRequest = createRequest({
      "x-forwarded-for": "not-an-ip\r\nX-Injected: true",
      "cf-connecting-ip": "evil-payload",
    });

    expect(extractRequestMetadata(mockRequest).ip).toBeUndefined();
    expect(
      extractRequestMetadata(mockRequest, {
        resolveClientIp: (req) => req.headers?.get("cf-connecting-ip"),
      }).ip,
    ).toBeUndefined();
  });

  it("should strip control characters and cap userAgent length at 512 characters", () => {
    const longAgent = `Mozilla/5.0\r\nInjected\0 ${"x".repeat(600)}`;
    const mockRequest = createRequest({
      "user-agent": longAgent,
    });

    const metadata = extractRequestMetadata(mockRequest);

    expect(metadata.userAgent).toBeDefined();
    expect(metadata.userAgent?.length).toBe(512);
    expect(metadata.userAgent).not.toContain("\r");
    expect(metadata.userAgent).not.toContain("\n");
    expect(metadata.userAgent).not.toContain("\0");
  });
});

describe("clientIpResolvers", () => {
  it("resolves provider-specific edge headers (cloudflare, vercel, fly, fastly)", () => {
    expect(
      extractRequestMetadata(createRequest({ "cf-connecting-ip": "198.51.100.77" }), {
        resolveClientIp: clientIpResolvers.cloudflare,
      }).ip,
    ).toBe("198.51.100.77");

    expect(
      extractRequestMetadata(
        createRequest({ "x-vercel-forwarded-for": "203.0.113.10, 10.0.0.1" }),
        { resolveClientIp: clientIpResolvers.vercel },
      ).ip,
    ).toBe("203.0.113.10");

    expect(
      extractRequestMetadata(createRequest({ "fly-client-ip": "2001:db8::42" }), {
        resolveClientIp: clientIpResolvers.fly,
      }).ip,
    ).toBe("2001:db8::42");

    expect(
      extractRequestMetadata(createRequest({ "fastly-client-ip": "198.51.100.88" }), {
        resolveClientIp: clientIpResolvers.fastly,
      }).ip,
    ).toBe("198.51.100.88");
  });

  it("resolves x-forwarded-for right-to-left using trustedHops (immune to left-side spoofing)", () => {
    // Attacker spoofed "1.2.3.4", AWS ALB appended real peer "198.51.100.5"
    const singleProxyReq = createRequest({
      "x-forwarded-for": "1.2.3.4, 198.51.100.5",
    });

    expect(
      extractRequestMetadata(singleProxyReq, {
        resolveClientIp: clientIpResolvers.forwardedFor(),
      }).ip,
    ).toBe("198.51.100.5");

    // CloudFront + AWS ALB (2 trusted hops): spoofed "1.2.3.4", real client "198.51.100.5", CloudFront edge "203.0.113.9"
    const twoProxyReq = createRequest({
      "x-forwarded-for": "1.2.3.4, 198.51.100.5, 203.0.113.9",
    });

    expect(
      extractRequestMetadata(twoProxyReq, {
        resolveClientIp: clientIpResolvers.forwardedFor({ trustedHops: 2 }),
      }).ip,
    ).toBe("198.51.100.5");
  });

  it("supports custom single or ordered header names via clientIpResolvers.header", () => {
    const req = createRequest({
      "true-client-ip": "not-an-ip",
      "x-real-ip": "198.51.100.12",
    });

    expect(
      extractRequestMetadata(req, {
        resolveClientIp: clientIpResolvers.header(["true-client-ip", "x-real-ip"]),
      }).ip,
    ).toBe("198.51.100.12");

    expect(
      extractRequestMetadata(createRequest({ "x-custom-ip": "203.0.113.55" }), {
        resolveClientIp: clientIpResolvers.header("x-custom-ip"),
      }).ip,
    ).toBe("203.0.113.55");
  });
});
