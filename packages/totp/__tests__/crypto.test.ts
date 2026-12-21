import { describe, expect, it } from "vitest";

import {
  decryptTotpSecret,
  encryptTotpSecret,
  generateBackupCodes,
  hashBackupCode,
  serializeCookie,
  signToken,
  verifyAndConsumeBackupCode,
  verifyToken,
} from "../src";

const MASTER_SECRET = "test-payload-master-secret-32-chars!!";

describe("TOTP cryptographic helpers", () => {
  it("encrypts and decrypts secrets with AES-256-GCM", () => {
    const plaintext = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
    const encrypted = encryptTotpSecret(plaintext, MASTER_SECRET);

    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(encrypted).not.toContain(plaintext);
    expect(decryptTotpSecret(encrypted, MASTER_SECRET)).toBe(plaintext);

    const encryptedSecond = encryptTotpSecret(plaintext, MASTER_SECRET);
    expect(encryptedSecond).not.toBe(encrypted);
    expect(decryptTotpSecret(encryptedSecond, MASTER_SECRET)).toBe(plaintext);
  });

  it("rejects tampered ciphertext, wrong secret, short auth tag, or invalid formats", () => {
    const encrypted = encryptTotpSecret("JBSWY3DPEHPK3PXP", MASTER_SECRET);

    expect(() => decryptTotpSecret(encrypted, "wrong-secret")).toThrow();
    expect(() => decryptTotpSecret("v2:abc:def:ghi", MASTER_SECRET)).toThrow(/format/);
    expect(() => decryptTotpSecret("v1::def:ghi", MASTER_SECRET)).toThrow(/Incomplete/);

    const parts = encrypted.split(":");
    parts[3] = `${parts[3]}X`;
    expect(() => decryptTotpSecret(parts.join(":"), MASTER_SECRET)).toThrow();

    const shortTagParts = encrypted.split(":");
    shortTagParts[2] = Buffer.alloc(4).toString("base64url");
    expect(() => decryptTotpSecret(shortTagParts.join(":"), MASTER_SECRET)).toThrow(
      /authentication tag length/,
    );
  });

  it("signs, verifies, and expires tokens", () => {
    const now = 1_700_000_000_000;
    const payload = {
      userId: "user-1",
      collection: "users",
      exp: Math.floor(now / 1000) + 300,
    };

    const token = signToken(payload, MASTER_SECRET);
    expect(verifyToken(token, MASTER_SECRET, now)).toEqual(payload);
    expect(verifyToken(token, MASTER_SECRET, now + 301_000)).toBeNull();
    expect(verifyToken(token, "wrong-secret", now)).toBeNull();
    expect(verifyToken(`${token}a`, MASTER_SECRET, now)).toBeNull();
    expect(verifyToken("not-a-valid-token", MASTER_SECRET, now)).toBeNull();
    expect(verifyToken(undefined, MASTER_SECRET, now)).toBeNull();
  });

  it("generates, hashes, verifies, and consumes single-use backup codes", () => {
    const codes = generateBackupCodes(4);
    expect(codes).toHaveLength(4);
    for (const code of codes) {
      expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    }
    expect(() => generateBackupCodes(-1)).toThrow(/non-negative/);

    const hashes = codes.map((code) => hashBackupCode(code, "user-42", MASTER_SECRET));
    const result = verifyAndConsumeBackupCode(
      codes[1]!.toLowerCase().replace("-", " "),
      hashes,
      "user-42",
      MASTER_SECRET,
    );
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.remainingHashes).toHaveLength(3);
      expect(
        verifyAndConsumeBackupCode(codes[1]!, result.remainingHashes, "user-42", MASTER_SECRET),
      ).toEqual({ valid: false });
    }

    expect(verifyAndConsumeBackupCode(codes[0]!, hashes, "user-99", MASTER_SECRET)).toEqual({
      valid: false,
    });
  });

  it("serializes HttpOnly cookies", () => {
    expect(serializeCookie("__totp_verified", "abc.123", { maxAge: 300, secure: true })).toBe(
      "__totp_verified=abc.123; Path=/; HttpOnly; SameSite=Lax; Max-Age=300; Secure",
    );
  });
});
