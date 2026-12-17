import { describe, expect, it } from "vitest";

import { evaluateLiveRevision } from "./live-sync";

describe("evaluateLiveRevision", () => {
  it("applies first payload and sequential increments", () => {
    expect(evaluateLiveRevision(null, 1)).toBe("apply");
    expect(evaluateLiveRevision(1, 2)).toBe("apply");
    expect(evaluateLiveRevision(2, undefined)).toBe("apply");
  });

  it("ignores duplicate or stale out-of-order versions", () => {
    expect(evaluateLiveRevision(4, 4)).toBe("ignore-duplicate");
    expect(evaluateLiveRevision(5, 3)).toBe("ignore-duplicate");
  });

  it("triggers resync when a version gap is detected", () => {
    expect(evaluateLiveRevision(2, 4)).toBe("gap-resync");
  });
});
