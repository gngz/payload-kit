import type { PayloadRequest } from "payload";
import { describe, expect, it } from "vitest";

import { extractRequestMetadata } from "../src/utils/metadata";

describe("extractRequestMetadata", () => {
  it("should return empty object if req is missing", () => {
    expect(extractRequestMetadata()).toEqual({});
  });

  it("should prefer cf-connecting-ip when present", () => {
    const mockRequest = {
      headers: new Headers({
        "cf-connecting-ip": "198.51.100.77",
        "x-forwarded-for": "203.0.113.195, 70.41.3.18",
      }),
    } as unknown as PayloadRequest;

    const metadata = extractRequestMetadata(mockRequest);

    expect(metadata.ip).toBe("198.51.100.77");
  });

  it("should extract IP from x-forwarded-for header", () => {
    const mockRequest = {
      headers: new Headers({
        "x-forwarded-for": "203.0.113.195, 70.41.3.18",
        "user-agent": "Mozilla/5.0 (Macintosh)",
      }),
    } as unknown as PayloadRequest;

    const metadata = extractRequestMetadata(mockRequest);

    expect(metadata.ip).toBe("203.0.113.195");
    expect(metadata.userAgent).toBe("Mozilla/5.0 (Macintosh)");
  });

  it("should fallback to x-real-ip if x-forwarded-for is missing", () => {
    const mockRequest = {
      headers: new Headers({
        "x-real-ip": "198.51.100.4",
      }),
    } as unknown as PayloadRequest;

    const metadata = extractRequestMetadata(mockRequest);

    expect(metadata.ip).toBe("198.51.100.4");
  });
});
