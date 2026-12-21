const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const BITS_PER_BYTE = 8;
const BASE32_BITS_PER_CHAR = 5;
const BASE32_CHAR_MASK = 0x1f;
const BYTE_MASK = 0xff;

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
    value = (value << BITS_PER_BYTE) | byte;
    bits += BITS_PER_BYTE;

    while (bits >= BASE32_BITS_PER_CHAR) {
      output += BASE32_ALPHABET[(value >>> (bits - BASE32_BITS_PER_CHAR)) & BASE32_CHAR_MASK];
      bits -= BASE32_BITS_PER_CHAR;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (BASE32_BITS_PER_CHAR - bits)) & BASE32_CHAR_MASK];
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

    value = (value << BASE32_BITS_PER_CHAR) | mapped;
    bits += BASE32_BITS_PER_CHAR;

    if (bits < BITS_PER_BYTE) {
      continue;
    }

    bytes.push((value >>> (bits - BITS_PER_BYTE)) & BYTE_MASK);
    bits -= BITS_PER_BYTE;
  }

  return Buffer.from(bytes);
}
