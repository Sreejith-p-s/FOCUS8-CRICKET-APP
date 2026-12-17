import { describe, expect, it } from "vitest";
import {
  applyBallEvent,
  generateScorecard,
  recalculateFromEvents,
} from "../engine.js";
import { ball, initialState, rules } from "./test-utils.js";

describe("Phase 1 scoring integrity", () => {
  it("rotates ends on a wide plus one completed run", () => {
    const result = applyBallEvent({
      currentState: initialState(),
      event: ball({ extrasType: "WIDE", extrasRuns: 2 }),
      rules,
    });
    expect(result.nextState).toMatchObject({
      score: 2,
      legalBalls: 0,
      strikerId: "p2",
      nonStrikerId: "p1",
    });
  });
  it("does not lose a wicket for retired hurt", () => {
    const event = ball({ wicket: { type: "RETIRED_HURT", outPlayerId: "p1" } });
    expect(
      applyBallEvent({ currentState: initialState(), event, rules }).nextState
        .wickets,
    ).toBe(0);
    const scorecard = generateScorecard({ events: [event], rules });
    expect(scorecard.wickets).toBe(0);
    expect(scorecard.fallOfWickets).toEqual([]);
    expect(scorecard.batters[0]?.out).toBe(false);
  });
  it("rejects scoring after the winning wide without changing state", () => {
    const won = applyBallEvent({
      currentState: initialState({ target: 1 }),
      event: ball({ extrasType: "WIDE", extrasRuns: 1 }),
      rules,
    });
    expect(won.nextState.isInningsComplete).toBe(true);
    const rejected = applyBallEvent({
      currentState: won.nextState,
      event: ball({ runsBatter: 6 }),
      rules,
    });
    expect(rejected.validationErrors).toContain("innings is already complete");
    expect(rejected.nextState).toEqual(won.nextState);
  });
  it("halts replay instead of silently dropping invalid history", () => {
    expect(() =>
      recalculateFromEvents({
        initialState: initialState(),
        events: [ball({ id: "bad", extrasRuns: -1 })],
        rules,
      }),
    ).toThrow("Replay failed at event bad");
  });
  it("ends a nine-player seven-over innings after 42 counted balls", () => {
    const result = recalculateFromEvents({
      initialState: initialState(),
      events: Array.from({ length: 42 }, () => ball()),
      rules: { ...rules, playersPerSide: 9, maxOvers: 7 },
    });
    expect(result.state).toMatchObject({
      legalBalls: 42,
      oversText: "7.0",
      isInningsComplete: true,
    });
  });
});
