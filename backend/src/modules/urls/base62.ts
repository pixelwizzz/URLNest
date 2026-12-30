/**
 * Base62 encoding and decoding for turning PostgreSQL sequence IDs into short codes.
 */

/** Case-sensitive digit set; character index equals numeric value. */
const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** Radix as a bigint because database IDs can exceed Number.MAX_SAFE_INTEGER. */
const BASE = BigInt(ALPHABET.length);

/** Encodes a non-negative database ID as a compact, URL-safe Base62 string. */
export function encodeBase62(id: bigint): string {
  // Negative values have no Base62 representation and indicate a programming error.
  if (id < 0n) {
    throw new RangeError("id must not be negative");
  }

  let remaining = id;
  let code = "";
  do {
    code = ALPHABET.charAt(Number(remaining % BASE)) + code;
    remaining /= BASE;
  } while (remaining > 0n);

  return code;
}

/** Decodes a Base62 string back into its non-negative bigint identifier. */
export function decodeBase62(code: string): bigint {
  if (code.length === 0) {
    throw new RangeError("Base62 code must not be empty");
  }

  let value = 0n;
  for (let index = 0; index < code.length; index += 1) {
    const ch = code.charAt(index);
    const digit = ALPHABET.indexOf(ch);
    if (digit === -1) {
      throw new RangeError(`Invalid Base62 character: ${ch}`);
    }
    value = value * BASE + BigInt(digit);
  }

  return value;
}
