import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiHttpError } from "../../lib/api";
import { ScoringConsole } from "./ScoringConsole";

const apiFetchMock = vi.fn();

vi.mock("../../lib/api", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../lib/api")>();
  return {
    ...original,
    apiFetch: (...args: unknown[]) => apiFetchMock(...args) as Promise<unknown>,
    authOptions: () => ({ token: "test-token" }),
  };
});

function matchPayload(overrides: Record<string, unknown> = {}) {
  return {
    id: "match_1",
    matchCode: "FPL-2026-001",
    status: "LIVE",
    version: 1,
    scorerEpoch: 1,
    rulesProfile: {
      ballsPerOver: 6,
      maxOversPerBowler: 2,
      allowConsecutiveOvers: false,
    },
    players: [
      { playerId: "p1", teamId: "team_a", player: { name: "Pruthvi" } },
      { playerId: "p2", teamId: "team_a", player: { name: "Rahul" } },
      { playerId: "p3", teamId: "team_a", player: { name: "Naveen" } },
      { playerId: "b1", teamId: "team_b", player: { name: "Kiran" } },
    ],
    matchState: {
      inningsId: "inn_1",
      battingTeamId: "team_a",
      bowlingTeamId: "team_b",
      strikerId: "p1",
      nonStrikerId: "p2",
      bowlerId: "b1",
      score: 0,
      wickets: 0,
      legalBalls: 0,
      oversText: "0.0",
      freeHitPending: false,
      awaitingNewBatter: false,
      vacantEnd: null,
      snapshot: {
        score: 0,
        wickets: 0,
        legalBalls: 0,
        oversText: "0.0",
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        lastOver: [],
      },
    },
    ...overrides,
  };
}

describe("ScoringConsole UI states, duplicate lock, and accessibility", () => {
  beforeEach(() => {
    localStorage.clear();
    apiFetchMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders score controls, prevents duplicate submission while pending, and updates score on 201", async () => {
    let resolveScore!: (value: unknown) => void;
    apiFetchMock.mockResolvedValueOnce(matchPayload()).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveScore = resolve;
        }),
    );

    render(<ScoringConsole matchId="match_1" />);

    await screen.findByText("Pruthvi *");
    const fourBtn = screen.getByRole("button", { name: "4" });
    expect(fourBtn).toHaveAttribute("type", "button");

    fireEvent.click(fourBtn);

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        /Pending: delivery is awaiting server confirmation/i,
      );
    });
    expect(fourBtn).toBeDisabled();

    // Second tap while pending is blocked cleanly
    fireEvent.click(fourBtn);
    expect(apiFetchMock).toHaveBeenCalledTimes(2);

    resolveScore({
      matchVersion: 2,
      matchState: {
        score: 4,
        wickets: 0,
        legalBalls: 1,
        oversText: "0.1",
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        lastOver: ["4"],
      },
    });

    await waitFor(() => {
      expect(screen.getByText("4/0")).toBeInTheDocument();
    });
  });

  it("displays explicit Rejected banner on 400 and Stale banner with Refresh/Discard controls on 409", async () => {
    apiFetchMock
      .mockResolvedValueOnce(matchPayload())
      .mockRejectedValueOnce(new ApiHttpError("Invalid run rule", 400))
      .mockRejectedValueOnce(new ApiHttpError("Stale match version", 409));

    render(<ScoringConsole matchId="match_1" />);
    await screen.findByText("Pruthvi *");

    fireEvent.click(screen.getByRole("button", { name: "1" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /Rejected: Invalid run rule/i,
      );
    });
    expect(localStorage.getItem("cricket:pending:match_1")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "2" }));
    const staleBanner = await screen.findByText(
      /Stale match version or scorer epoch/i,
    );
    expect(staleBanner).toHaveAttribute("role", "status");
    expect(
      screen.getByRole("button", { name: "Refresh server state" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Discard queued delivery" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Discard queued delivery" }),
    );
    expect(localStorage.getItem("cricket:pending:match_1")).toBeNull();
  });

  it("displays explicit Disconnected recovery banner on network error", async () => {
    apiFetchMock
      .mockResolvedValueOnce(matchPayload())
      .mockRejectedValueOnce(new TypeError("Failed to fetch"));

    render(<ScoringConsole matchId="match_1" />);
    await screen.findByText("Pruthvi *");

    fireEvent.click(screen.getByRole("button", { name: "6" }));
    const disconnectedBanner = await screen.findByText(
      /Disconnected: delivery saved locally/i,
    );
    expect(disconnectedBanner).toHaveAttribute("role", "status");
    expect(
      screen.getByRole("button", { name: "Retry pending delivery" }),
    ).toBeEnabled();
  });

  it("shows End Innings (No Batsmen Left) when awaitingNewBatter has no eligible batters", async () => {
    const stuckMatch = matchPayload({
      players: [
        { playerId: "p1", teamId: "team_a", player: { name: "Pruthvi" } },
        { playerId: "p2", teamId: "team_a", player: { name: "Rahul" } },
        { playerId: "b1", teamId: "team_b", player: { name: "Kiran" } },
      ],
      matchState: {
        inningsId: "inn_1",
        battingTeamId: "team_a",
        bowlingTeamId: "team_b",
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "b1",
        score: 6,
        wickets: 1,
        legalBalls: 7,
        oversText: "1.1",
        freeHitPending: false,
        awaitingNewBatter: true,
        vacantEnd: "striker",
        snapshot: {
          score: 6,
          wickets: 1,
          legalBalls: 7,
          oversText: "1.1",
          strikerId: "p1",
          nonStrikerId: "p2",
          bowlerId: "b1",
          awaitingNewBatter: true,
          vacantEnd: "striker",
          dismissedBatterIds: ["p1"],
          lastOver: ["W"],
        },
      },
    });
    const breakMatch = matchPayload({
      status: "INNINGS_BREAK",
      version: 2,
      matchState: {
        ...stuckMatch.matchState,
        awaitingNewBatter: false,
      },
    });

    apiFetchMock
      .mockResolvedValueOnce(stuckMatch)
      .mockResolvedValueOnce({ status: "INNINGS_BREAK", matchVersion: 2 })
      .mockResolvedValueOnce(breakMatch);

    render(<ScoringConsole matchId="match_1" />);
    const endBtn = await screen.findByRole("button", {
      name: /End Innings \(No Batsmen Left\)/i,
    });
    fireEvent.click(endBtn);

    await waitFor(() => {
      expect(apiFetchMock).toHaveBeenCalledWith(
        "/matches/match_1/end-innings",
        expect.objectContaining({ method: "POST" }),
      );
      expect(screen.getByText("INNINGS_BREAK")).toBeInTheDocument();
    });
  });
});
