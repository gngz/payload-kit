import { describe, expect, it } from "vitest";

import {
  decryptTotpSecret,
  encryptTotpSecret,
  generateBackupCodes,
  hashBackupCode,
  isSafeReturnToUrl,
  normalizeBackupCode,
  parseCookieHeader,
  serializeCookie,
  signPendingToken,
  verifyAndConsumeBackupCode,
  verifyPendingToken,
} from "../src";

const MASTER_SECRET = "test-payload-master-secret-32-chars!!";

describe("TOTP cryptographic helpers", () => {
  it("encrypts and decrypts secrets with AES-256-GCM", () => {
    const plaintext = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
    const encrypted = encryptTotpSecret(plaintext, MASTER_SECRET);

    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(encrypted).not.toContain(plaintext);
    expect(decryptTotpSecret(encrypted, MASTER_SECRET)).toBe(plaintext);

    // Random IV ensures unique ciphertexts
    const encryptedSecond = encryptTotpSecret(plaintext, MASTER_SECRET);
    expect(encryptedSecond).not.toBe(encrypted);
    expect(decryptTotpSecret(encryptedSecond, MASTER_SECRET)).toBe(plaintext);
  });

  it("rejects tampered ciphertext, wrong secret, or invalid formats", () => {
    const encrypted = encryptTotpSecret("JBSWY3DPEHPK3PXP", MASTER_SECRET);

    expect(() => decryptTotpSecret(encrypted, "wrong-secret")).toThrow();
    expect(() => decryptTotpSecret("v2:abc:def:ghi", MASTER_SECRET)).toThrow(/format/);
    expect(() => decryptTotpSecret("v1::def:ghi", MASTER_SECRET)).toThrow(/Incomplete/);

    const parts = encrypted.split(":");
    parts[3] = `${parts[3]}X`;
    expect(() => decryptTotpSecret(parts.join(":"), MASTER_SECRET)).toThrow();

    // Rejects shortened AES-GCM auth tag
    const shortTagParts = encrypted.split(":");
    shortTagParts[2] = Buffer.alloc(4).toString("base64url");
    expect(() => decryptTotpSecret(shortTagParts.join(":"), MASTER_SECRET)).toThrow(
      /authentication tag length/,
    );
  });

  it("validates safe relative returnTo URLs", () => {
    expect(isSafeReturnToUrl("/admin")).toBe(true);
    expect(isSafeReturnToUrl("/admin/collections/posts?page=2")).toBe(true);
    expect(isSafeReturnToUrl("https://evil.example")).toBe(false);
    expect(isSafeReturnToUrl("//evil.example")).toBe(false);
    expect(isSafeReturnToUrl(String.raw`/\evil.example`)).toBe(false);
    expect(isSafeReturnToUrl("/admin/login")).toBe(false);
    expect(isSafeReturnToUrl("/admin\r\nSet-Cookie: a=b")).toBe(false);
  });

  it("signs, verifies, and expires pending tokens", () => {
    const now = 1_700_000_000_000;
    const payload = {
      userId: "user-1",
      collection: "users",
      purpose: "login" as const,
      exp: Math.floor(now / 1000) + 300,
      attempts: 0,
    };

    const token = signPendingToken(payload, MASTER_SECRET);
    expect(verifyPendingToken(token, MASTER_SECRET, undefined, now)).toEqual(payload);

    // Expired
    expect(verifyPendingToken(token, MASTER_SECRET, undefined, now + 301_000)).toBeNull();

    // Wrong key
    expect(verifyPendingToken(token, "wrong-secret", undefined, now)).toBeNull();

    // Tampered
    expect(verifyPendingToken(`${token}a`, MASTER_SECRET, undefined, now)).toBeNull();
    expect(verifyPendingToken("not-a-valid-token", MASTER_SECRET, undefined, now)).toBeNull();
    expect(verifyPendingToken(undefined, MASTER_SECRET, undefined, now)).toBeNull();
  });

  it("generates, hashes, verifies, and consumes single-use backup codes", () => {
    const codes = generateBackupCodes(4);
    expect(codes).toHaveLength(4);
    for (const code of codes) {
      expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    }
    expect(normalizeBackupCode("ab23-cd45")).toBe("AB23CD45");
    expect(() => generateBackupCodes(-1)).toThrow(/non-negative/);

    const hashes = codes.map((code) => hashBackupCode(code, "user-42", MASTER_SECRET));

    // Matches case-insensitively and without hyphen
    const result = verifyAndConsumeBackupCode(
      codes[1]!.toLowerCase().replace("-", " "),
      hashes,
      "user-42",
      MASTER_SECRET,
    );
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.remainingHashes).toHaveLength(3);
      // Cannot be reused once consumed
      const replay = verifyAndConsumeBackupCode(
        codes[1]!,
        result.remainingHashes,
        "user-42",
        MASTER_SECRET,
      );
      expect(replay).toEqual({ valid: false });
    }

    // Wrong user ID fails even with correct code
    expect(verifyAndConsumeBackupCode(codes[0]!, hashes, "user-99", MASTER_SECRET)).toEqual({
      valid: false,
    });
  });

  it("parses and serializes HTTP cookies", () => {
    const cookie = serializeCookie("__totp_pending", "abc.123", {
      maxAge: 300,
      httpOnly: true,
      secure: true,
      sameSite: "Lax",
      path: "/",
    });
    expect(cookie).toBe(
      "__totp_pending=abc.123; Max-Age=300; Path=/; HttpOnly; Secure; SameSite=Lax",
    );

    const parsed = parseCookieHeader("foo=bar; __totp_pending=abc.123; encoded=hello%20world");
    expect(parsed).toEqual({
      foo: "bar",
      __totp_pending: "abc.123",
      encoded: "hello world",
    });
    expect(parseCookieHeader(null)).toEqual({});
  });
});
