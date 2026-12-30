/**
 * Unit tests for Base62 encoding and decoding.
 */

import { describe, expect, it } from "vitest";
import { decodeBase62, encodeBase62 } from "../modules/urls/index.js";

describe("Base62 encoding and decoding", () => {
  it("encodes known boundary and sequence-start values accurately", () => {
    expect(encodeBase62(0n)).toBe("0");
    expect(encodeBase62(61n)).toBe("z");
    expect(encodeBase62(62n)).toBe("10");
    // Sequence starts at 100000, yielding a 3-character code ("Q0u").
    expect(encodeBase62(100_000n)).toBe("Q0u");
  });

  it("round-trips values beyond Number.MAX_SAFE_INTEGER", () => {
    const largeId = BigInt(Number.MAX_SAFE_INTEGER) + 987_654_321n;
    const encoded = encodeBase62(largeId);
    expect(decodeBase62(encoded)).toBe(largeId);
  });

  it("rejects negative IDs and invalid Base62 characters", () => {
    expect(() => encodeBase62(-1n)).toThrow(RangeError);
    expect(() => decodeBase62("")).toThrow(RangeError);
    expect(() => decodeBase62("abc-123")).toThrow(RangeError);
  });
});
