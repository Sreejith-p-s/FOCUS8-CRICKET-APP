import { describe, expect, it } from "vitest";

import { sharedPackageName } from "./index.js";

describe("@cricket-scorer/shared", () => {
  it("exports the canonical workspace package identifier", () => {
    expect(sharedPackageName).toBe("@cricket-scorer/shared");
  });
});
