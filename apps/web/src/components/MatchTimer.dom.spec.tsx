import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MatchTimer, computeElapsedMs, formatMatchElapsed } from "./MatchTimer";

describe("MatchTimer", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("formats elapsed durations under and over one hour", () => {
    expect(formatMatchElapsed(0)).toBe("00:00");
    expect(formatMatchElapsed(255_000)).toBe("04:15");
    expect(formatMatchElapsed(3_930_000)).toBe("1:05:30");
  });

  it("ticks every second while LIVE and accounts for paused duration", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-16T10:01:00.000Z"));

    render(
      <MatchTimer
        startedAt="2026-12-16T10:00:00.000Z"
        accumulatedPauseMs={15_000}
        status="LIVE"
        label="Match time"
      />,
    );

    expect(screen.getByText("00:45")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    expect(screen.getByText("00:48")).toBeInTheDocument();
  });

  it("freezes elapsed time when PAUSED or COMPLETED and hides before match start", () => {
    const pausedMs = computeElapsedMs({
      startedAt: "2026-12-16T10:00:00.000Z",
      pausedAt: "2026-12-16T10:05:00.000Z",
      accumulatedPauseMs: 30_000,
      status: "PAUSED",
      nowMs: Date.parse("2026-12-16T10:20:00.000Z"),
    });
    expect(pausedMs).toBe(270_000);

    const { rerender, container } = render(
      <MatchTimer
        startedAt="2026-12-16T10:00:00.000Z"
        endedAt="2026-12-16T10:12:30.000Z"
        status="COMPLETED"
        label="Match time"
      />,
    );
    expect(screen.getByText("12:30")).toBeInTheDocument();
    expect(screen.getByText("Match time (Final)")).toBeInTheDocument();

    rerender(<MatchTimer startedAt={null} status="DRAFT" label="Match time" />);
    expect(container).toBeEmptyDOMElement();
  });
});
