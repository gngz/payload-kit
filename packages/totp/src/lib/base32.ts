const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

const BASE32_LOOKUP = new Map<string, number>();
for (const [index, character] of [...BASE32_ALPHABET].entries()) {
  BASE32_LOOKUP.set(character, index);
}

/**
Encodes a binary buffer into an RFC 4648 Base32 string without padding.

@param input - Raw bytes to encode.
@returns Uppercase Base32 string without `=` padding.
*/
export function base32Encode(input: Uint8Array): string {
  if (input.length === 0) {
    return "";
  }

  let output = "";
  let bits = 0;
  let value = 0;

  for (const byte of input) {
    value = (value << 8) | byte;
    bits += 8;

    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

/**
Decodes an RFC 4648 Base32 string (case-insensitive, ignoring whitespace and `=` padding)
into a Node `Buffer`.

@param input - Base32-encoded string.
@returns Decoded bytes.
@throws Error when the input contains invalid Base32 characters.
*/
export function base32Decode(input: string): Buffer {
  const normalized = input.toUpperCase().replaceAll(/[\s=-]+/g, "");
  if (normalized.length === 0) {
    return Buffer.alloc(0);
  }

  const bytes: number[] = [];
  let bits = 0;
  let value = 0;

  for (const character of normalized) {
    const mapped = BASE32_LOOKUP.get(character);
    if (mapped === undefined) {
      throw new Error(`Invalid Base32 character: "${character}"`);
    }

    value = (value << 5) | mapped;
    bits += 5;

    if (bits < 8) {
      continue;
    }

    bytes.push((value >>> (bits - 8)) & 0xff);
    bits -= 8;
  }

  return Buffer.from(bytes);
}
