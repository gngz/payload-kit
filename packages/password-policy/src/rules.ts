import type { PasswordPolicyOptions, PasswordRule } from "./types";
import { createPasswordValidator } from "./validator";

/**
Minimum required length for user passwords under the default policy.
*/
export const PASSWORD_MIN_LENGTH = 12;

/**
Maximum allowed length for user passwords under the default policy.
*/
export const PASSWORD_MAX_LENGTH = 128;

/**
Common password fragments, normalized to lowercase alphanumerics.

Matching is substring-based so trivial leetspeak and suffixes
(e.g. `P@ssw0rd123!`) are still rejected by the base fragment.
*/
const COMMON_PASSWORD_PATTERNS: readonly string[] = [
  "123456",
  "123456789",
  "9876543210",
  "qwerty",
  "azerty",
  "asdfgh",
  "zxcvbnm",
  "abcdefgh",
  "password",
  "passw0rd",
  "letmein",
  "welcome",
  "admin",
  "administrator",
  "root",
  "login",
  "master",
  "dragon",
  "monkey",
  "football",
  "baseball",
  "iloveyou",
  "sunshine",
  "princess",
  "superman",
  "batman",
  "trustno1",
  "shadow",
  "michael",
  "jennifer",
  "hunter",
  "freedom",
  "whatever",
  "starwars",
  "computer",
  "internet",
  "samsung",
  "google",
  "facebook",
  "linkedin",
  "twitter",
  "instagram",
  "youtube",
  "mercedes",
  "ferrari",
  "porsche",
  "chocolate",
  "butterfly",
  "summer",
  "winter",
  "spring",
  "autumn",
];

/**
Fields inspected for personal information embedded in passwords.
*/
const DEFAULT_PERSONAL_INFO_FIELDS: readonly string[] = ["email", "name", "username"];

/**
Minimum length for a personal-info token to be considered meaningful.
*/
const MIN_PERSONAL_TOKEN_LENGTH = 4;

/**
Normalizes a value for case-, accent-, and separator-insensitive comparison.

@param value - Raw string to normalize.
@returns Lowercase alphanumeric-only representation.
*/
function normalize(value: string): string {
  return value
    .normalize("NFKD")
    .replaceAll(/[\u{0300}-\u{036F}]/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]/g, "");
}

/**
Extracts meaningful personal-info tokens from document data.

Email addresses are reduced to their local part so shared company domains
do not cause false positives. Tokens shorter than four characters are
ignored to avoid rejecting passwords that merely contain common particles.

@param data - Document data being validated.
@param fields - Field names to inspect.
@returns Normalized, de-duplicated personal-info tokens.
*/
function extractPersonalTokens(
  data: Record<string, unknown> | undefined,
  fields: readonly string[],
): string[] {
  const tokens = new Set<string>();

  for (const field of fields) {
    const value = data?.[field];
    if (typeof value !== "string") continue;

    const localPart = field === "email" ? value.split("@", 1)[0] : value;

    for (const token of localPart.split(/[^\p{L}\p{N}]+/u)) {
      const normalizedToken = normalize(token);
      if (normalizedToken.length >= MIN_PERSONAL_TOKEN_LENGTH) {
        tokens.add(normalizedToken);
      }
    }

    if (field === "email") {
      continue;
    }

    const normalizedValue = normalize(value);
    if (normalizedValue.length >= MIN_PERSONAL_TOKEN_LENGTH) {
      tokens.add(normalizedValue);
    }
  }

  return [...tokens];
}

/**
Normalizes a value for common-password comparison, including common
leetspeak substitutions (`P@ssw0rd` → `password`).

@param value - Raw string to normalize.
@returns Lowercase alphanumeric-only representation.
*/
function normalizeCommon(value: string): string {
  return value
    .normalize("NFKD")
    .replaceAll(/[\u{0300}-\u{036F}]/gu, "")
    .toLowerCase()
    .replaceAll(/[@4]/g, "a")
    .replaceAll("3", "e")
    .replaceAll(/[1|!]/g, "i")
    .replaceAll("0", "o")
    .replaceAll(/[$5]/g, "s")
    .replaceAll("7", "t")
    .replaceAll(/[^a-z0-9]/g, "");
}

/**
Common fragments pre-normalized once at module load.
*/
const NORMALIZED_COMMON_PATTERNS: readonly string[] = COMMON_PASSWORD_PATTERNS.map((pattern) =>
  normalizeCommon(pattern),
);

/**
Minimum length of a repeated, sequential, or keyboard run treated as weak.
*/
const MIN_WEAK_RUN_LENGTH = 4;

/**
Minimum number of times a block must repeat before it is considered weak.
*/
const MIN_BLOCK_REPETITIONS = 3;

/**
Keyboard rows used to detect predictable key sequences.
*/
const KEYBOARD_ROWS: readonly string[] = [
  "qwertyuiop",
  "asdfghjkl",
  "zxcvbnm",
  "azertyuiop",
  "qsdfghjklm",
  "wxcvbn",
];

/**
Builds every fixed-length fragment of a string.

@param value - String to split into fragments.
@returns All overlapping fragments of {@link MIN_WEAK_RUN_LENGTH} characters.
*/
function buildFragments(value: string): string[] {
  return Array.from({ length: Math.max(value.length - MIN_WEAK_RUN_LENGTH + 1, 0) }, (_, index) =>
    value.slice(index, index + MIN_WEAK_RUN_LENGTH),
  );
}

/**
Keyboard fragments (forward and reversed) precomputed once at module load.
*/
const KEYBOARD_PATTERNS: ReadonlySet<string> = new Set(
  KEYBOARD_ROWS.flatMap((row) => [
    ...buildFragments(row),
    ...buildFragments([...row].toReversed().join("")),
  ]),
);

/**
Character classes considered when detecting sequential runs.
*/
type CharacterClass = "digit" | "letter" | "other";

/**
Classifies a single character as an ASCII letter, digit, or other.

Only ASCII characters participate in sequence detection so accented letters
and symbols never produce false positives.

@param character - Single-character string to classify.
@returns The character class.
*/
function classifyCharacter(character: string): CharacterClass {
  const codePoint = character.codePointAt(0) ?? 0;
  if (codePoint >= 0x30 && codePoint <= 0x39) return "digit";
  if (codePoint >= 0x61 && codePoint <= 0x7a) return "letter";
  return "other";
}

/**
Determines whether a password contains three or more identical consecutive
characters.

@param value - Raw password.
@returns `true` when a repeated-character run is present.
*/
function hasRepeatedCharacters(value: string): boolean {
  return /(.)\1{2,}/u.test(value);
}

/**
Determines whether a password contains an ascending or descending run of
four or more letters or digits (e.g. `abcd`, `9876`).

@param value - Raw password.
@returns `true` when a sequential run is present.
*/
function hasSequentialRun(value: string): boolean {
  const characters = [...value.toLowerCase()];
  let ascending = 1;
  let descending = 1;

  for (const [index, current] of characters.entries()) {
    const previous = characters[index - 1];
    if (previous === undefined) continue;

    const previousClass = classifyCharacter(previous);
    const isComparable = previousClass !== "other" && previousClass === classifyCharacter(current);
    const delta = isComparable ? (current.codePointAt(0) ?? 0) - (previous.codePointAt(0) ?? 0) : 0;

    ascending = isComparable && delta === 1 ? ascending + 1 : 1;
    descending = isComparable && delta === -1 ? descending + 1 : 1;

    if (ascending >= MIN_WEAK_RUN_LENGTH || descending >= MIN_WEAK_RUN_LENGTH) {
      return true;
    }
  }

  return false;
}

/**
Determines whether a password contains a predictable keyboard run
(e.g. `qwer`, `asdf`, or their reversed forms).

@param value - Raw password.
@returns `true` when a keyboard run is present.
*/
function hasKeyboardPattern(value: string): boolean {
  return buildFragments(value.toLowerCase()).some((fragment) => KEYBOARD_PATTERNS.has(fragment));
}

/**
Determines whether a password is the same block repeated three or more times
(e.g. `Ab1!Ab1!Ab1!`).

@param value - Raw password.
@returns `true` when the password is a repeated block.
*/
function isRepeatedBlock(value: string): boolean {
  const maximumBlockSize = Math.floor(value.length / MIN_BLOCK_REPETITIONS);

  return Array.from({ length: maximumBlockSize }, (_, index) => index + 1).some((size) => {
    if (value.length % size !== 0) return false;

    const block = value.slice(0, size);
    return Array.from({ length: value.length / size }, (_, repetition) =>
      value.slice(repetition * size, (repetition + 1) * size),
    ).every((part) => part === block);
  });
}

/**
Determines whether a password contains structural weak patterns that are
easy to guess despite meeting length and complexity requirements.

@param password - Plain-text password to evaluate.
@returns `true` when a repeated run, sequence, keyboard run, or repeated
block is detected.
*/
function hasWeakPattern(password: string): boolean {
  return (
    hasRepeatedCharacters(password) ||
    hasSequentialRun(password) ||
    hasKeyboardPattern(password) ||
    isRepeatedBlock(password)
  );
}

/**
Determines whether a password contains a well-known common fragment.

@param password - Plain-text password to evaluate.
@returns `true` when the normalized password contains a common fragment.
*/
function isCommonPassword(password: string): boolean {
  const normalized = normalizeCommon(password);
  return NORMALIZED_COMMON_PATTERNS.some((pattern) => normalized.includes(pattern));
}

function hasAtMostCodePoints(password: string, maxCodePoints: number): boolean {
  // Each Unicode code point occupies 1 or 2 UTF-16 code units
  if (password.length > maxCodePoints * 2) {
    return false;
  }
  if (password.length <= maxCodePoints) {
    return true;
  }

  let count = 0;
  for (const _ of password) {
    count += 1;
    if (count > maxCodePoints) {
      return false;
    }
  }
  return true;
}

function hasAtLeastCodePoints(password: string, minCodePoints: number): boolean {
  if (minCodePoints <= 0) {
    return true;
  }
  if (password.length < minCodePoints) {
    return false;
  }

  let count = 0;
  for (const _ of password) {
    count += 1;
    if (count >= minCodePoints) {
      return true;
    }
  }
  return false;
}

/**
Builds an ordered list of {@link PasswordRule}s from {@link PasswordPolicyOptions}.

@param options - Rule configuration flags and bounds.
@returns Composed list of password rules.
*/
export function buildPasswordRules(options: PasswordPolicyOptions = {}): PasswordRule[] {
  const {
    minLength = PASSWORD_MIN_LENGTH,
    maxLength = PASSWORD_MAX_LENGTH,
    requireLowercase = true,
    requireUppercase = true,
    requireNumber = true,
    requireSpecialChar = true,
    rejectCommonPasswords = true,
    rejectWeakPatterns = true,
    rejectPersonalInfo = true,
    personalInfoFields = DEFAULT_PERSONAL_INFO_FIELDS,
    extraRules = [],
  } = options;

  // Enforce maxLength first so oversized passwords are rejected in O(1) before any iteration
  const rules: PasswordRule[] = [
    {
      check: (password) => hasAtMostCodePoints(password, maxLength),
      messages: {
        pt: `A palavra-passe não pode exceder ${maxLength} caracteres.`,
        en: `Password must be at most ${maxLength} characters long.`,
      },
    },
    {
      check: (password) => hasAtLeastCodePoints(password, minLength),
      messages: {
        pt: `A palavra-passe deve ter pelo menos ${minLength} caracteres.`,
        en: `Password must be at least ${minLength} characters long.`,
      },
    },
  ];

  if (requireLowercase) {
    rules.push({
      check: (password) => /[a-z]/.test(password),
      messages: {
        pt: "A palavra-passe deve incluir pelo menos uma letra minúscula.",
        en: "Password must include at least one lowercase letter.",
      },
    });
  }

  if (requireUppercase) {
    rules.push({
      check: (password) => /[A-Z]/.test(password),
      messages: {
        pt: "A palavra-passe deve incluir pelo menos uma letra maiúscula.",
        en: "Password must include at least one uppercase letter.",
      },
    });
  }

  if (requireNumber) {
    rules.push({
      check: (password) => /\d/.test(password),
      messages: {
        pt: "A palavra-passe deve incluir pelo menos um número.",
        en: "Password must include at least one number.",
      },
    });
  }

  if (requireSpecialChar) {
    rules.push({
      check: (password) => /[^A-Za-z0-9]/.test(password),
      messages: {
        pt: "A palavra-passe deve incluir pelo menos um carácter especial.",
        en: "Password must include at least one special character.",
      },
    });
  }

  if (rejectCommonPasswords) {
    rules.push({
      check: (password) => !isCommonPassword(password),
      messages: {
        pt: "A palavra-passe é demasiado comum ou fácil de adivinhar.",
        en: "Password is too common or easy to guess.",
      },
    });
  }

  if (rejectWeakPatterns) {
    rules.push({
      check: (password) => !hasWeakPattern(password),
      messages: {
        pt: "A palavra-passe contém padrões fracos (repetições ou sequências) fáceis de adivinhar.",
        en: "Password contains weak patterns (repeats or sequences) that are easy to guess.",
      },
    });
  }

  if (rejectPersonalInfo) {
    rules.push({
      check: (password, context) => {
        const normalizedPassword = normalize(password);
        return extractPersonalTokens(context.data, personalInfoFields).every(
          (token) => !normalizedPassword.includes(token),
        );
      },
      messages: {
        pt: "A palavra-passe não deve conter o seu nome, email ou nome de utilizador.",
        en: "Password must not contain your name, email, or username.",
      },
    });
  }

  return [...rules, ...extraRules];
}

/**
Default password policy rules.
*/
export const DEFAULT_PASSWORD_RULES: readonly PasswordRule[] = buildPasswordRules();

/**
Validates a plain-text password against {@link DEFAULT_PASSWORD_RULES}.
*/
export const validatePassword = createPasswordValidator(DEFAULT_PASSWORD_RULES);
