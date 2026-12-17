import { describe, expect, it } from "vitest";

import { sanitizeLogDetail } from "./log-sanitizer";

describe("sanitizeLogDetail", () => {
  it("redacts database URIs, file paths, secrets, and raw SQL from logs", () => {
    const dbErr = new Error(
      "ECONNREFUSED postgresql://postgres:supersecret@db.internal:5432/cricket_scorer",
    );
    const out1 = sanitizeLogDetail(dbErr);
    expect(out1).toContain("[REDACTED_CONNECTION_URI]");
    expect(out1).not.toContain("supersecret");
    expect(out1).not.toContain("db.internal");

    const sqlErr = new Error(
      "Invalid `prisma.ballEvent.create()` invocation: SELECT * FROM \"BallEvent\" WHERE id = '123'",
    );
    const out2 = sanitizeLogDetail(sqlErr);
    expect(out2).not.toContain("BallEvent");
    expect(out2).not.toContain("SELECT");

    const secretText = sanitizeLogDetail(
      "redis://:myredispass@cache:6379 failed token=abc123 file:prisma/local.db",
    );
    expect(secretText).not.toContain("myredispass");
    expect(secretText).not.toContain("abc123");
    expect(secretText).not.toContain("local.db");
  });
});
