import { describe, expect, it } from "vitest";

import { calculateResult } from "../index";
import { rules } from "./test-utils";

describe("result calculation", () => {
  it("calculates win by wickets for chase", () => {
    const result = calculateResult({
      firstInnings: { battingTeamId: "teamA", score: 50, wickets: 2 },
      secondInnings: { battingTeamId: "teamB", score: 51, wickets: 1 },
      rules,
    });

    expect(result.type).toBe("WIN_BY_WICKETS");
    expect(result.winnerTeamId).toBe("teamB");
    expect(result.margin).toBe(1);
  });

  it("calculates win by runs", () => {
    const result = calculateResult({
      firstInnings: { battingTeamId: "teamA", score: 50, wickets: 2 },
      secondInnings: { battingTeamId: "teamB", score: 48, wickets: 2 },
      rules,
    });

    expect(result.type).toBe("WIN_BY_RUNS");
    expect(result.winnerTeamId).toBe("teamA");
    expect(result.margin).toBe(2);
  });

  it("calculates tie", () => {
    const result = calculateResult({
      firstInnings: { battingTeamId: "teamA", score: 50, wickets: 2 },
      secondInnings: { battingTeamId: "teamB", score: 50, wickets: 2 },
      rules,
    });

    expect(result.type).toBe("TIE");
  });
});
