"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { apiFetch, authOptions } from "../../lib/api";

export type PlayerHistoryItem = {
  id: string;
  matchId: string;
  matchCode: string;
  datePlayed: string;
  teamId: string | null;
  teamName: string;
  opponentName: string;
  format: string;
  overs: number;
  venue: string | null;
  status: string;
  verificationLabel: string;
  resultMessage: string | null;
  resultRevision: number;
  isLive: boolean;
  scorecardPath: string;
  batting: {
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    out: boolean;
    dismissalType: string | null;
    batted: boolean;
  };
  bowling: {
    balls: number;
    overs: string;
    runs: number;
    wickets: number;
    wides: number;
    noBalls: number;
  };
  fielding: {
    catches: number;
    runOuts: number;
    stumpings: number;
  };
};

export type PlayerProfileResponse = {
  player: {
    id: string;
    name: string;
    photoUrl?: string | null;
    battingStyle?: string | null;
    bowlingStyle?: string | null;
    isClaimed?: boolean;
    teams?: Array<{
      team: { id: string; name: string; shortName?: string | null };
    }>;
  };
  careerStats: {
    matches: number;
    battingInnings: number;
    runs: number;
    balls: number;
    highestScore: number;
    notOuts: number;
    fifties: number;
    hundreds: number;
    fours: number;
    sixes: number;
    bowlingInnings: number;
    bowlingBalls: number;
    bowlingRuns: number;
    bowlingWickets: number;
    bestBowlingWickets: number;
    bestBowlingRuns: number;
    catches: number;
    runOuts: number;
    stumpings: number;
  };
  rates: {
    battingAverage: number | null;
    battingStrikeRate: number | null;
    bowlingAverage: number | null;
    bowlingEconomy: number | null;
    bowlingStrikeRate: number | null;
  };
  matchStats: PlayerHistoryItem[];
  livePerformances: PlayerHistoryItem[];
  nextCursor: string | null;
};

function formatRate(val: number | null | undefined): string {
  return typeof val === "number" ? val.toFixed(2) : "—";
}

function formatBattingCell(entry: PlayerHistoryItem): string {
  if (!entry.batting.batted) return "Did not bat";
  return `${entry.batting.runs}${entry.batting.out ? "" : "*"} (${entry.batting.balls})`;
}

function formatBowlingCell(entry: PlayerHistoryItem): string {
  if (entry.bowling.balls === 0) return "—";
  return `${entry.bowling.overs}-${entry.bowling.runs}-${entry.bowling.wickets}`;
}

export function PlayerProfileClient({ playerId }: { playerId: string }) {
  const [data, setData] = useState<PlayerProfileResponse | null>(null);
  const [history, setHistory] = useState<PlayerHistoryItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await apiFetch<PlayerProfileResponse>(
        `/players/${encodeURIComponent(playerId)}/stats`,
        authOptions(),
      );
      setData(payload);
      setHistory(payload.matchStats);
      setNextCursor(payload.nextCursor);
      setError(null);
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message;
      setError(msg || "Unable to load player profile.");
    } finally {
      setLoading(false);
    }
  }, [playerId]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await apiFetch<{
        items: PlayerHistoryItem[];
        nextCursor: string | null;
      }>(
        `/players/${encodeURIComponent(playerId)}/matches?cursor=${encodeURIComponent(nextCursor)}`,
        authOptions(),
      );
      setHistory((prev) => [...prev, ...page.items]);
      setNextCursor(page.nextCursor);
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message;
      setError(msg || "Unable to load additional matches.");
    } finally {
      setLoadingMore(false);
    }
  }

  if (loading) {
    return (
      <main className="page stack">
        <p className="muted" role="status">
          Loading player career profile...
        </p>
      </main>
    );
  }

  if (error && !data) {
    return (
      <main className="page stack">
        <div className="page-header">
          <div>
            <p className="eyebrow">Player profile</p>
            <h1>Player unavailable</h1>
          </div>
        </div>
        <section className="panel stack">
          <p role="alert">{error}</p>
          <div>
            <button
              className="button"
              onClick={() => void loadProfile()}
              type="button"
            >
              Retry
            </button>
          </div>
        </section>
      </main>
    );
  }

  if (!data) return null;

  const { player, careerStats: stats, rates, livePerformances } = data;
  const distinctTeams = Array.from(
    new Set([
      ...(player.teams?.map((t) => t.team.name) ?? []),
      ...history.map((h) => h.teamName),
      ...livePerformances.map((h) => h.teamName),
    ]),
  ).filter((name) => Boolean(name) && name !== "Unknown");

  return (
    <main className="page stack">
      <div className="page-header">
        <div>
          <p className="eyebrow">
            Player legacy • {player.isClaimed ? "Claimed" : "Unclaimed profile"}
          </p>
          <h1>{player.name}</h1>
          <p className="muted">
            {[
              player.battingStyle,
              player.bowlingStyle,
              distinctTeams.length > 0 ? distinctTeams.join(", ") : null,
            ]
              .filter(Boolean)
              .join(" • ") || "Registered cricket player"}
          </p>
        </div>
      </div>

      {error ? (
        <p role="alert" className="muted">
          {error}
        </p>
      ) : null}

      <section className="grid" aria-label="Career summary">
        {[
          ["Matches", String(stats.matches)],
          ["Runs", String(stats.runs)],
          ["Average", formatRate(rates.battingAverage)],
          ["Strike rate", formatRate(rates.battingStrikeRate)],
          ["Highest score", String(stats.highestScore)],
          ["Wickets", String(stats.bowlingWickets)],
          [
            "Best bowling",
            stats.bowlingInnings > 0
              ? `${stats.bestBowlingWickets}/${stats.bestBowlingRuns}`
              : "—",
          ],
          ["Catches", String(stats.catches)],
        ].map(([label, value]) => (
          <article className="score-tile" key={label}>
            <span className="score-value">{value}</span>
            <span className="muted">{label}</span>
          </article>
        ))}
      </section>

      <section
        className="panel stack"
        aria-label="Batting and bowling breakdown"
      >
        <h2>Career Breakdown</h2>
        <div className="grid">
          <div>
            <h3>Batting</h3>
            <p className="muted">
              Innings: <strong>{stats.battingInnings}</strong> • Runs:{" "}
              <strong>{stats.runs}</strong> • Balls:{" "}
              <strong>{stats.balls}</strong> • Not outs:{" "}
              <strong>{stats.notOuts}</strong>
            </p>
            <p className="muted">
              Avg: <strong>{formatRate(rates.battingAverage)}</strong> • SR:{" "}
              <strong>{formatRate(rates.battingStrikeRate)}</strong> • 4s:{" "}
              <strong>{stats.fours}</strong> • 6s:{" "}
              <strong>{stats.sixes}</strong> • 50s:{" "}
              <strong>{stats.fifties}</strong> • 100s:{" "}
              <strong>{stats.hundreds}</strong>
            </p>
          </div>
          <div>
            <h3>Bowling &amp; Fielding</h3>
            <p className="muted">
              Innings: <strong>{stats.bowlingInnings}</strong> • Balls:{" "}
              <strong>{stats.bowlingBalls}</strong> • Runs:{" "}
              <strong>{stats.bowlingRuns}</strong> • Wickets:{" "}
              <strong>{stats.bowlingWickets}</strong>
            </p>
            <p className="muted">
              Avg: <strong>{formatRate(rates.bowlingAverage)}</strong> • Econ:{" "}
              <strong>{formatRate(rates.bowlingEconomy)}</strong> • SR:{" "}
              <strong>{formatRate(rates.bowlingStrikeRate)}</strong> • Run-outs:{" "}
              <strong>{stats.runOuts}</strong> • Stumpings:{" "}
              <strong>{stats.stumpings}</strong>
            </p>
          </div>
        </div>
      </section>

      {livePerformances.length > 0 ? (
        <section
          className="panel stack"
          aria-label="Live and provisional innings"
        >
          <h2>Live &amp; Provisional Innings</h2>
          <p className="muted">
            Shown separately while in progress — excluded from career totals
            until match completion.
          </p>
          <table className="table">
            <thead>
              <tr>
                <th>Match</th>
                <th>Team</th>
                <th>Status</th>
                <th>Batting</th>
                <th>Bowling</th>
                <th>Scorecard</th>
              </tr>
            </thead>
            <tbody>
              {livePerformances.map((entry) => (
                <tr key={entry.id}>
                  <td>
                    {entry.teamName} vs {entry.opponentName} ({entry.overs} ov)
                  </td>
                  <td>{entry.teamName}</td>
                  <td>{entry.verificationLabel}</td>
                  <td>{formatBattingCell(entry)}</td>
                  <td>{formatBowlingCell(entry)}</td>
                  <td>
                    <Link href={entry.scorecardPath}>Live Scorecard</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      <section className="panel stack" aria-label="Match history">
        <h2>Completed Match History</h2>
        {history.length === 0 ? (
          <p className="muted">
            No completed eligible matches recorded yet for this player.
          </p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Team</th>
                <th>Opponent</th>
                <th>Format</th>
                <th>Batting</th>
                <th>Bowling</th>
                <th>Result</th>
                <th>Scorecard</th>
              </tr>
            </thead>
            <tbody>
              {history.map((entry) => (
                <tr key={entry.id}>
                  <td>{new Date(entry.datePlayed).toLocaleDateString()}</td>
                  <td>{entry.teamName}</td>
                  <td>{entry.opponentName}</td>
                  <td>
                    {entry.format} ({entry.overs} ov)
                  </td>
                  <td>{formatBattingCell(entry)}</td>
                  <td>{formatBowlingCell(entry)}</td>
                  <td>
                    {entry.resultMessage ?? entry.verificationLabel} (
                    {entry.verificationLabel})
                  </td>
                  <td>
                    <Link href={entry.scorecardPath}>View Scorecard</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {nextCursor ? (
          <div>
            <button
              className="button"
              disabled={loadingMore}
              onClick={() => void loadMore()}
              type="button"
            >
              {loadingMore ? "Loading..." : "Load more matches"}
            </button>
          </div>
        ) : null}
      </section>
    </main>
  );
}
