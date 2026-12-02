import { describe, expect, it } from "vitest";

import {
  buildPasswordRules,
  createPasswordValidator,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  validatePassword,
} from "../src";

describe("validatePassword", () => {
  it("accepts a strong password meeting all policy rules", () => {
    expect(validatePassword("PayloadKit#2026")).toBe(true);
  });

  it("rejects passwords shorter than the minimum length in pt and en (counting Unicode code points)", () => {
    expect(validatePassword("Ab1!short", { locale: "pt" })).toContain(String(PASSWORD_MIN_LENGTH));
    expect(validatePassword("Ab1!short", { locale: "en" })).toContain("at least");
    // 4 ASCII + 4 emoji = 12 UTF-16 code units, but only 8 Unicode code points
    expect(validatePassword("Aa1!😀😁😂😃", { locale: "en" })).toContain("at least");
  });

  it("rejects passwords exceeding the maximum length", () => {
    const tooLong = `Aa1!${"a".repeat(PASSWORD_MAX_LENGTH)}`;
    expect(validatePassword(tooLong, { locale: "en" })).toContain(String(PASSWORD_MAX_LENGTH));
  });

  it("rejects passwords without a lowercase letter", () => {
    expect(validatePassword("PAYLOADKIT#2026", { locale: "en" })).toContain("lowercase");
  });

  it("rejects passwords without an uppercase letter", () => {
    expect(validatePassword("payloadkit#2026", { locale: "en" })).toContain("uppercase");
  });

  it("rejects passwords without a digit", () => {
    expect(validatePassword("PayloadKit#Pass", { locale: "en" })).toContain("number");
  });

  it("rejects passwords without a special character", () => {
    expect(validatePassword("PayloadKit2026", { locale: "en" })).toContain("special");
  });
});

describe("hardening rules", () => {
  it("rejects common password fragments including leetspeak variants", () => {
    expect(validatePassword("P@ssw0rd#2026", { locale: "en" })).toContain("common");
    expect(validatePassword("Qwerty#2026Aa", { locale: "pt" })).toContain("comum");
  });

  it("rejects passwords containing the user's name, email local part, or username", () => {
    const context = {
      data: {
        email: "diogo.silva@example.com",
        name: "Diogo Silva",
        username: "dsilva",
      },
    };

    expect(validatePassword("Diogo#2026Strong", { locale: "en", context })).toContain("name");
    expect(validatePassword("DiogoSilva#2026", { locale: "en", context })).toContain("name");
    expect(validatePassword("Xk7#mQp2!vLr", { locale: "en", context })).toBe(true);
  });

  it("detects accented personal information", () => {
    expect(
      validatePassword("Joao#2026Strong", {
        locale: "en",
        context: { data: { name: "João" } },
      }),
    ).toContain("name");
  });

  it("rejects structurally predictable passwords", () => {
    expect(validatePassword("Aa1!aaaaaaaa", { locale: "en" })).toContain("weak patterns");
    expect(validatePassword("Aa1!12341234", { locale: "en" })).toContain("weak patterns");
    expect(validatePassword("Aa1!wxyzPq9X", { locale: "en" })).toContain("weak patterns");
    expect(validatePassword("Aa1!ertyuiop", { locale: "en" })).toContain("weak patterns");
    expect(validatePassword("Ab1!Ab1!Ab1!", { locale: "en" })).toContain("weak patterns");
    expect(validatePassword("Ab1!Ab1!Ab1!", { locale: "pt" })).toContain("padrões fracos");
  });

  it("accepts strong passwords without structural patterns", () => {
    expect(validatePassword("Xk7#mQp2!vLr", { locale: "en" })).toBe(true);
  });

  it("allows disabling the hardening rules", () => {
    const rules = buildPasswordRules({
      rejectCommonPasswords: false,
      rejectWeakPatterns: false,
      rejectPersonalInfo: false,
    });
    const validate = createPasswordValidator(rules);

    expect(
      validate("P@ssw0rd#2026", {
        locale: "en",
        context: { data: { name: "Password" } },
      }),
    ).toBe(true);
  });
});

describe("buildPasswordRules & createPasswordValidator", () => {
  it("supports custom minLength, disabled flags, extraRules, and locale fallback", () => {
    const rules = buildPasswordRules({
      minLength: 8,
      requireSpecialChar: false,
      extraRules: [
        {
          check: (p) => !p.includes(" "),
          messages: { pt: "Sem espaços.", en: "No spaces.", es: "Sin espacios." },
        },
      ],
    });
    const validate = createPasswordValidator(rules, "pt");

    expect(validate("Xk7#mQp2")).toBe(true);
    expect(validate("Xkq 7#mQp", { locale: "es" })).toBe("Sin espacios.");
    expect(validate("short", { locale: "fr" })).toContain("8");
    expect(validate("short", { locale: "constructor" })).toContain("8");
    expect(validate("short", { locale: "__proto__" })).toContain("8");
  });
});
