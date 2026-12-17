import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { LiveScoreHeader } from "./LiveScoreHeader";

describe("LiveScoreHeader accessibility & state rendering", () => {
  it("renders score, teams, chase target, and Connected label", () => {
    render(
      <LiveScoreHeader
        connected
        score={{
          matchCode: "FPL-2026-001",
          status: "LIVE",
          teamA: { id: "a", name: "Focus Strikers" },
          teamB: { id: "b", name: "Local Royals" },
          battingTeam: "Focus Strikers",
          score: 48,
          wickets: 2,
          oversText: "4.3",
          target: 86,
          requiredRuns: 38,
          ballsRemaining: 15,
        }}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Focus Strikers vs Local Royals" }),
    ).toBeInTheDocument();
    expect(screen.getByText("48/2")).toBeInTheDocument();
    expect(screen.getByText("4.3")).toBeInTheDocument();
    expect(screen.getByText("86")).toBeInTheDocument();
    expect(screen.getByText("38 (15b)")).toBeInTheDocument();
    expect(screen.getByLabelText("Connected")).toBeInTheDocument();
  });

  it("renders Disconnected icon label and final result banner when offline", () => {
    render(
      <LiveScoreHeader
        connected={false}
        score={{
          matchCode: "FPL-2026-002",
          status: "FINAL",
          resultMessage: "Focus Strikers won by 10 runs",
        }}
      />,
    );

    expect(screen.getByLabelText("Disconnected")).toBeInTheDocument();
    expect(
      screen.getByText("Focus Strikers won by 10 runs"),
    ).toBeInTheDocument();
  });
});
