import { describe, expect, it } from "vitest";

import {
  base32Decode,
  base32Encode,
  buildOtpauthUri,
  generateHotpCode,
  generateTotpCode,
  generateTotpSecret,
  getTotpCounter,
  verifyTotpCode,
} from "../src";

// RFC 6238 Appendix B test secrets (ASCII "12345678901234567890" etc.)
const RFC_SHA1_SECRET = base32Encode(Buffer.from("12345678901234567890", "ascii"));
const RFC_SHA256_SECRET = base32Encode(Buffer.from("12345678901234567890123456789012", "ascii"));
const RFC_SHA512_SECRET = base32Encode(
  Buffer.from("1234567890123456789012345678901234567890123456789012345678901234", "ascii"),
);

describe("base32Encode / base32Decode", () => {
  it("encodes and decodes RFC 4648 test vectors", () => {
    expect(base32Encode(Buffer.from(""))).toBe("");
    expect(base32Encode(Buffer.from("f"))).toBe("MY");
    expect(base32Encode(Buffer.from("fo"))).toBe("MZXQ");
    expect(base32Encode(Buffer.from("foo"))).toBe("MZXW6");
    expect(base32Encode(Buffer.from("foob"))).toBe("MZXW6YQ");
    expect(base32Encode(Buffer.from("fooba"))).toBe("MZXW6YTB");
    expect(base32Encode(Buffer.from("foobar"))).toBe("MZXW6YTBOI");

    expect(base32Decode("mzxw6ytboi==").toString("utf8")).toBe("foobar");
    expect(base32Decode("MZXW 6YTB-OI").toString("utf8")).toBe("foobar");
    expect(base32Decode("").length).toBe(0);
  });

  it("throws on invalid Base32 characters", () => {
    expect(() => base32Decode("INVALID!1890")).toThrow(/Invalid Base32 character/);
  });
});

describe("RFC 6238 TOTP & RFC 4226 HOTP", () => {
  it("matches official RFC 6238 Appendix B test vectors", () => {
    // Timestamp 59s -> 94287082 (SHA1), 46119246 (SHA256), 90693936 (SHA512)
    expect(
      generateTotpCode(RFC_SHA1_SECRET, { timestamp: 59_000, digits: 8, algorithm: "SHA1" }),
    ).toBe("94287082");
    expect(
      generateTotpCode(RFC_SHA256_SECRET, { timestamp: 59_000, digits: 8, algorithm: "SHA256" }),
    ).toBe("46119246");
    expect(
      generateTotpCode(RFC_SHA512_SECRET, { timestamp: 59_000, digits: 8, algorithm: "SHA512" }),
    ).toBe("90693936");

    // Timestamp 1111111109s
    expect(
      generateTotpCode(RFC_SHA1_SECRET, {
        timestamp: 1_111_111_109_000,
        digits: 8,
        algorithm: "SHA1",
      }),
    ).toBe("07081804");
    expect(
      generateTotpCode(RFC_SHA256_SECRET, {
        timestamp: 1_111_111_109_000,
        digits: 8,
        algorithm: "SHA256",
      }),
    ).toBe("68084774");

    // Timestamp 20000000000s
    expect(
      generateTotpCode(RFC_SHA1_SECRET, {
        timestamp: 20_000_000_000_000,
        digits: 8,
        algorithm: "SHA1",
      }),
    ).toBe("65353130");
  });

  it("generates secrets with valid Base32 encoding and rejects small byte lengths", () => {
    const secret = generateTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Decode(secret).length).toBe(20);

    expect(() => generateTotpSecret(8)).toThrow(/byteLength/);
  });

  it("rejects invalid HOTP/TOTP parameters", () => {
    expect(() => generateHotpCode(RFC_SHA1_SECRET, -1)).toThrow(/counter/);
    expect(() => generateHotpCode("", 0)).toThrow(/empty/);
    expect(() => getTotpCounter(Date.now(), 0)).toThrow(/period/);
  });

  it("verifies codes within clock-skew window and enforces anti-replay", () => {
    const secret = generateTotpSecret();
    const baseTimestamp = 1_700_000_000_000;
    const currentCode = generateTotpCode(secret, { timestamp: baseTimestamp });
    const previousCode = generateTotpCode(secret, { timestamp: baseTimestamp - 30_000 });
    const tooOldCode = generateTotpCode(secret, { timestamp: baseTimestamp - 90_000 });

    const exact = verifyTotpCode(secret, currentCode, { timestamp: baseTimestamp });
    expect(exact).toEqual({
      valid: true,
      counter: getTotpCounter(baseTimestamp),
      delta: 0,
    });

    // Supports spaces/hyphens in submitted code
    const formatted = verifyTotpCode(secret, `${currentCode.slice(0, 3)}-${currentCode.slice(3)}`, {
      timestamp: baseTimestamp,
    });
    expect(formatted.valid).toBe(true);

    // Accepts previous window (-1)
    const skewed = verifyTotpCode(secret, previousCode, { timestamp: baseTimestamp, window: 1 });
    expect(skewed).toEqual({
      valid: true,
      counter: getTotpCounter(baseTimestamp) - 1,
      delta: -1,
    });

    // Rejects code outside window
    expect(verifyTotpCode(secret, tooOldCode, { timestamp: baseTimestamp, window: 1 })).toEqual({
      valid: false,
    });

    // Rejects replay of same or older counter
    expect(
      verifyTotpCode(secret, currentCode, {
        timestamp: baseTimestamp,
        lastUsedCounter: getTotpCounter(baseTimestamp),
      }),
    ).toEqual({ valid: false });

    // Rejects non-numeric / malformed codes
    expect(verifyTotpCode(secret, "abcdef", { timestamp: baseTimestamp })).toEqual({
      valid: false,
    });
    expect(verifyTotpCode(secret, "123", { timestamp: baseTimestamp })).toEqual({ valid: false });
  });

  it("builds standards-compliant otpauth:// provisioning URIs", () => {
    const uri = buildOtpauthUri({
      secret: "JBSWY3DPEHPK3PXP",
      accountName: "alice@example.com",
      issuer: "Acme App",
      algorithm: "SHA256",
      digits: 6,
      period: 30,
    });

    expect(uri).toBe(
      "otpauth://totp/Acme%20App:alice%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=Acme+App&algorithm=SHA256&digits=6&period=30",
    );
  });
});
