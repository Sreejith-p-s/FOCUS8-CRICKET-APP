import { describe, expect, it } from "vitest";

import { generateMatchCode } from "./match-code.util";

describe("generateMatchCode", () => {
  it("uses sanitized team prefixes, UTC year, and random suffix", () => {
    const code = generateMatchCode("Focus Strikers", "Local Rivals");

    expect(code).toMatch(/^FOC-LOC-\d{4}-[A-F0-9]{6}$/);
  });
});
