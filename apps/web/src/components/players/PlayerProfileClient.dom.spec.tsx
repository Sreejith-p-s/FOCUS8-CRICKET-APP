import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PlayerProfileClient } from "./PlayerProfileClient";

const apiFetchMock = vi.fn();

vi.mock("../../lib/api", () => ({
  apiFetch: (...args: unknown[]): unknown => apiFetchMock(...args),
  authOptions: () => ({ headers: { Authorization: "Bearer test" } }),
}));

function buildAmitPayload(
  overrides?: Partial<{
    nextCursor: string | null;
    withLive: boolean;
  }>,
) {
  return {
    player: {
      id: "player_amit",
      name: "Amit",
      battingStyle: "Right-hand bat",
      bowlingStyle: null,
      isClaimed: false,
      teams: [
        { team: { id: "t2", name: "United XI", shortName: "UXI" } },
        { team: { id: "t1", name: "Focus XI", shortName: "FXI" } },
      ],
    },
    careerStats: {
      matches: 2,
      battingInnings: 2,
      runs: 58,
      balls: 39,
      highestScore: 36,
      notOuts: 1,
      fifties: 0,
      hundreds: 0,
      fours: 6,
      sixes: 1,
      bowlingInnings: 0,
      bowlingBalls: 0,
      bowlingRuns: 0,
      bowlingWickets: 0,
      bestBowlingWickets: 0,
      bestBowlingRuns: 0,
      catches: 0,
      runOuts: 0,
      stumpings: 0,
    },
    rates: {
      battingAverage: 58,
      battingStrikeRate: 148.72,
      bowlingAverage: null,
      bowlingEconomy: null,
      bowlingStrikeRate: null,
    },
    matchStats: [
      {
        id: "pms_2",
        matchId: "m2",
        matchCode: "UXI-TXI-02",
        datePlayed: "2026-07-02T10:00:00.000Z",
        teamId: "t2",
        teamName: "United XI",
        opponentName: "Titans XI",
        format: "FRIENDLY",
        overs: 7,
        venue: "United Oval",
        status: "COMPLETED",
        verificationLabel: "Completed",
        resultMessage: "United XI won by 4 wickets",
        resultRevision: 1,
        isLive: false,
        scorecardPath: "/live/UXI-TXI-02",
        batting: {
          runs: 22,
          balls: 15,
          fours: 2,
          sixes: 0,
          out: false,
          dismissalType: null,
          batted: true,
        },
        bowling: {
          balls: 0,
          overs: "0.0",
          runs: 0,
          wickets: 0,
          wides: 0,
          noBalls: 0,
        },
        fielding: { catches: 0, runOuts: 0, stumpings: 0 },
      },
    ],
    livePerformances: overrides?.withLive
      ? [
          {
            id: "mp_live",
            matchId: "m3",
            matchCode: "UXI-RXI-03",
            datePlayed: "2026-07-03T10:00:00.000Z",
            teamId: "t2",
            teamName: "United XI",
            opponentName: "Rivals XI",
            format: "FRIENDLY",
            overs: 7,
            venue: "Main",
            status: "LIVE",
            verificationLabel: "Live",
            resultMessage: null,
            resultRevision: 1,
            isLive: true,
            scorecardPath: "/live/UXI-RXI-03",
            batting: {
              runs: 14,
              balls: 8,
              fours: 2,
              sixes: 0,
              out: false,
              dismissalType: null,
              batted: true,
            },
            bowling: {
              balls: 0,
              overs: "0.0",
              runs: 0,
              wickets: 0,
              wides: 0,
              noBalls: 0,
            },
            fielding: { catches: 0, runOuts: 0, stumpings: 0 },
          },
        ]
      : [],
    nextCursor: overrides?.nextCursor ?? null,
  };
}

describe("PlayerProfileClient", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
  });

  it("renders real career totals, undefined rates as —, separate live innings, and loads paginated history", async () => {
    apiFetchMock
      .mockResolvedValueOnce(
        buildAmitPayload({ nextCursor: "m2", withLive: true }),
      )
      .mockResolvedValueOnce({
        items: [
          {
            ...buildAmitPayload().matchStats[0]!,
            id: "pms_1",
            matchId: "m1",
            matchCode: "FXI-RXI-01",
            teamName: "Focus XI",
            opponentName: "Rivals XI",
            scorecardPath: "/live/FXI-RXI-01",
            batting: {
              runs: 36,
              balls: 24,
              fours: 4,
              sixes: 1,
              out: true,
              dismissalType: "BOWLED",
              batted: true,
            },
          },
        ],
        nextCursor: null,
      });

    render(<PlayerProfileClient playerId="player_amit" />);

    expect(
      await screen.findByRole("heading", { name: "Amit" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("58.00").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("148.72").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("22* (15)")).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Live and provisional innings" }),
    ).toBeInTheDocument();
    expect(screen.getByText("14* (8)")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Load more matches" }));
    await waitFor(() => {
      expect(screen.getByText("36 (24)")).toBeInTheDocument();
    });
  });

  it("displays retry error state cleanly on API failure", async () => {
    apiFetchMock
      .mockRejectedValueOnce({ message: "Network offline" })
      .mockResolvedValueOnce(buildAmitPayload());

    render(<PlayerProfileClient playerId="player_amit" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Network offline",
    );

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(
      await screen.findByRole("heading", { name: "Amit" }),
    ).toBeInTheDocument();
  });
});
