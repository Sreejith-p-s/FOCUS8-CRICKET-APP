"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, authOptions } from "../lib/api";

type TeamPlayerItem = {
  playerId: string;
  player: { id: string; name: string };
};

type ScorerOption = {
  id: string;
  name: string;
  role: string;
};

type Match = {
  id: string;
  matchCode: string;
  status: string;
  resultMessage?: string | null;
  visibility?: string;
  publishedRevision?: number;
  teamAId: string;
  teamBId: string;
  scorerId: string | null;
  scorer?: { id: string; name: string; role: string } | null;
  tossWinnerId: string | null;
  tossDecision: "BAT" | "BOWL" | null;
  teamA: { id: string; name: string };
  teamB: { id: string; name: string };
  players: {
    playerId: string;
    teamId: string;
    role?: string | null;
    player: { name: string };
  }[];
  innings: { inningsNumber: number }[];
  matchState: { score: number; wickets: number; oversText: string } | null;
};

type TeamDetail = {
  id: string;
  name: string;
  players: TeamPlayerItem[];
};

type InningsCard = {
  inningsNumber: number;
  battingTeamId: string;
  total: number;
  wickets: number;
  overs: string;
  batters: {
    playerId: string;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    out: boolean;
  }[];
  bowlers: {
    playerId: string;
    overs: string;
    runs: number;
    wickets: number;
    economy: number;
  }[];
};

type ScorecardSummary = {
  total: number;
  wickets: number;
  overs: string;
  batters: {
    playerId: string;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    out: boolean;
  }[];
  bowlers: {
    playerId: string;
    overs: string;
    runs: number;
    wickets: number;
    economy: number;
  }[];
  innings?: InningsCard[];
};

export function MatchLifecycle({ matchId }: { matchId: string }) {
  const [match, setMatch] = useState<Match | null>(null);
  const [teamARoster, setTeamARoster] = useState<TeamPlayerItem[]>([]);
  const [teamBRoster, setTeamBRoster] = useState<TeamPlayerItem[]>([]);
  const [scorers, setScorers] = useState<ScorerOption[]>([]);
  const [selectedScorerId, setSelectedScorerId] = useState("");
  const [selectedA, setSelectedA] = useState<string[]>([]);
  const [selectedB, setSelectedB] = useState<string[]>([]);
  const [captainA, setCaptainA] = useState("");
  const [wkA, setWkA] = useState("");
  const [captainB, setCaptainB] = useState("");
  const [wkB, setWkB] = useState("");
  const [tossWinnerId, setTossWinnerId] = useState("");
  const [tossDecision, setTossDecision] = useState<"BAT" | "BOWL">("BAT");
  const [scorecard, setScorecard] = useState<ScorecardSummary | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reopenReason, setReopenReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const m = await apiFetch<Match>(`/matches/${matchId}`, authOptions());
    setMatch(m);
    setTossWinnerId(m.tossWinnerId ?? m.teamAId);
    setTossDecision(m.tossDecision ?? "BAT");

    if (m.status === "DRAFT" || m.status === "READY") {
      const [tA, tB, scorerList] = await Promise.all([
        apiFetch<TeamDetail>(`/teams/${m.teamAId}`, authOptions()).catch(
          () => null,
        ),
        apiFetch<TeamDetail>(`/teams/${m.teamBId}`, authOptions()).catch(
          () => null,
        ),
        apiFetch<ScorerOption[]>("/matches/scorers", authOptions()).catch(
          () => [],
        ),
      ]);
      const rosterA = tA?.players ?? [];
      const rosterB = tB?.players ?? [];
      setTeamARoster(rosterA);
      setTeamBRoster(rosterB);
      setScorers(scorerList);
      setSelectedScorerId(m.scorerId ?? scorerList[0]?.id ?? "");

      const savedA = m.players.filter((p) => p.teamId === m.teamAId);
      const savedB = m.players.filter((p) => p.teamId === m.teamBId);
      const idsA =
        savedA.length > 0
          ? savedA.map((p) => p.playerId)
          : rosterA.map((p) => p.playerId);
      const idsB =
        savedB.length > 0
          ? savedB.map((p) => p.playerId)
          : rosterB.map((p) => p.playerId);
      setSelectedA(idsA);
      setSelectedB(idsB);

      setCaptainA(
        savedA.find((p) => p.role?.includes("CAPTAIN"))?.playerId ??
          idsA[0] ??
          "",
      );
      setWkA(
        savedA.find(
          (p) => p.role?.includes("WK") || p.role?.includes("WICKETKEEPER"),
        )?.playerId ??
          idsA[1] ??
          idsA[0] ??
          "",
      );
      setCaptainB(
        savedB.find((p) => p.role?.includes("CAPTAIN"))?.playerId ??
          idsB[0] ??
          "",
      );
      setWkB(
        savedB.find(
          (p) => p.role?.includes("WK") || p.role?.includes("WICKETKEEPER"),
        )?.playerId ??
          idsB[1] ??
          idsB[0] ??
          "",
      );
    }

    if (
      m.status === "COMPLETED" ||
      m.status === "PROVISIONAL" ||
      m.status === "FINAL" ||
      m.status === "INNINGS_BREAK"
    ) {
      const sc = await apiFetch<ScorecardSummary>(
        `/matches/${matchId}/scorecard`,
        authOptions(),
      ).catch(() => null);
      setScorecard(sc);
    }
  }, [matchId]);

  useEffect(() => {
    void load().catch(() =>
      setError("Sign in as Admin/Organizer to manage this match."),
    );
  }, [load]);

  async function act(
    action: string,
    body?: Record<string, unknown>,
    successMsg?: string,
  ) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await apiFetch(`/matches/${matchId}/${action}`, {
        method: "POST",
        ...authOptions(),
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      await load();
      if (successMsg) setNotice(successMsg);
    } catch (e) {
      const errObj = e as { message?: string | string[] };
      const msg = Array.isArray(errObj?.message)
        ? errObj.message.join(", ")
        : errObj?.message;
      setError(msg ?? "Action failed");
    } finally {
      setBusy(false);
    }
  }

  function togglePlayer(team: "A" | "B", playerId: string) {
    if (team === "A") {
      setSelectedA((prev) =>
        prev.includes(playerId)
          ? prev.filter((id) => id !== playerId)
          : [...prev, playerId],
      );
    } else {
      setSelectedB((prev) =>
        prev.includes(playerId)
          ? prev.filter((id) => id !== playerId)
          : [...prev, playerId],
      );
    }
  }

  function roleFor(playerId: string, captainId: string, wkId: string): string {
    if (playerId === captainId && playerId === wkId) return "CAPTAIN_WK";
    if (playerId === captainId) return "CAPTAIN";
    if (playerId === wkId) return "WICKETKEEPER";
    return "PLAYER";
  }

  async function savePlayingXi() {
    if (!match) return;
    if (
      !captainA ||
      !selectedA.includes(captainA) ||
      !captainB ||
      !selectedB.includes(captainB)
    ) {
      setError("Each team must have a selected Captain.");
      return;
    }
    const players = [
      ...selectedA.map((playerId) => ({
        teamId: match.teamAId,
        playerId,
        role: roleFor(playerId, captainA, wkA),
      })),
      ...selectedB.map((playerId) => ({
        teamId: match.teamBId,
        playerId,
        role: roleFor(playerId, captainB, wkB),
      })),
    ];
    await act(
      "playing-xi",
      { players },
      "Lineup confirmed (READY). Proceed to Toss.",
    );
  }

  async function saveToss() {
    if (!tossWinnerId) return;
    await act("toss", { tossWinnerId, tossDecision }, "Toss saved.");
  }

  async function assignSelectedScorer() {
    if (!selectedScorerId) {
      setError("Select a scorer first.");
      return;
    }
    await act(
      "assign-scorer",
      { scorerId: selectedScorerId },
      "Scorer assigned.",
    );
  }

  const firstBattingTeam =
    match && tossWinnerId
      ? tossDecision === "BAT"
        ? tossWinnerId === match.teamAId
          ? match.teamA.name
          : match.teamB.name
        : tossWinnerId === match.teamAId
          ? match.teamB.name
          : match.teamA.name
      : "";
  const firstBowlingTeam =
    match && firstBattingTeam
      ? firstBattingTeam === match.teamA.name
        ? match.teamB.name
        : match.teamA.name
      : "";

  const playerName = (id: string) =>
    match?.players.find((p) => p.playerId === id)?.player.name ?? id;

  const teamName = (id: string) =>
    match ? (id === match.teamAId ? match.teamA.name : match.teamB.name) : id;

  const readyToStart =
    match?.status === "READY" &&
    Boolean(match.tossWinnerId) &&
    Boolean(match.scorerId) &&
    match.players.length >= 2;

  return (
    <section className="panel stack">
      {match && (
        <>
          <h2>
            {match.teamA.name} vs {match.teamB.name}
          </h2>
          <p>
            Status: <strong>{match.status}</strong>
            {match.publishedRevision ? ` (Rev ${match.publishedRevision})` : ""}
            {match.scorer
              ? ` • Scorer: ${match.scorer.name}`
              : " • No scorer assigned"}
            {match.tossWinnerId && match.tossDecision
              ? ` • Toss: ${match.tossWinnerId === match.teamAId ? match.teamA.name : match.teamB.name} chose ${match.tossDecision}`
              : ""}
          </p>
          {match.resultMessage ? (
            <p>
              Result: <strong>{match.resultMessage}</strong>
            </p>
          ) : null}
          {match.matchState && (
            <p>
              Score:{" "}
              <strong>
                {match.matchState.score}/{match.matchState.wickets}
              </strong>{" "}
              ({match.matchState.oversText} ov)
            </p>
          )}
          <div className="row" style={{ gap: "0.5rem", flexWrap: "wrap" }}>
            <Link className="button" href={`/live/${match.matchCode}`}>
              View / share live score
            </Link>
            <Link className="button" href={`/matches/${matchId}/score`}>
              Open scoring console
            </Link>
          </div>

          {(match.status === "DRAFT" || match.status === "READY") && (
            <div className="stack" style={{ marginTop: "0.75rem" }}>
              <h3>1. Select Playing Squads, Captain & Wicketkeeper</h3>
              <div className="grid">
                <div className="panel stack">
                  <strong>
                    {match.teamA.name} ({selectedA.length} selected)
                  </strong>
                  {teamARoster.map((item) => (
                    <label
                      key={item.playerId}
                      className="row"
                      style={{ gap: "0.5rem", alignItems: "center" }}
                    >
                      <input
                        type="checkbox"
                        checked={selectedA.includes(item.playerId)}
                        onChange={() => togglePlayer("A", item.playerId)}
                      />
                      <span>{item.player.name}</span>
                    </label>
                  ))}
                  <label className="field">
                    <span>Captain</span>
                    <select
                      value={captainA}
                      onChange={(e) => setCaptainA(e.target.value)}
                    >
                      {teamARoster
                        .filter((r) => selectedA.includes(r.playerId))
                        .map((r) => (
                          <option key={r.playerId} value={r.playerId}>
                            {r.player.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>Wicketkeeper</span>
                    <select
                      value={wkA}
                      onChange={(e) => setWkA(e.target.value)}
                    >
                      {teamARoster
                        .filter((r) => selectedA.includes(r.playerId))
                        .map((r) => (
                          <option key={r.playerId} value={r.playerId}>
                            {r.player.name}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>

                <div className="panel stack">
                  <strong>
                    {match.teamB.name} ({selectedB.length} selected)
                  </strong>
                  {teamBRoster.map((item) => (
                    <label
                      key={item.playerId}
                      className="row"
                      style={{ gap: "0.5rem", alignItems: "center" }}
                    >
                      <input
                        type="checkbox"
                        checked={selectedB.includes(item.playerId)}
                        onChange={() => togglePlayer("B", item.playerId)}
                      />
                      <span>{item.player.name}</span>
                    </label>
                  ))}
                  <label className="field">
                    <span>Captain</span>
                    <select
                      value={captainB}
                      onChange={(e) => setCaptainB(e.target.value)}
                    >
                      {teamBRoster
                        .filter((r) => selectedB.includes(r.playerId))
                        .map((r) => (
                          <option key={r.playerId} value={r.playerId}>
                            {r.player.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>Wicketkeeper</span>
                    <select
                      value={wkB}
                      onChange={(e) => setWkB(e.target.value)}
                    >
                      {teamBRoster
                        .filter((r) => selectedB.includes(r.playerId))
                        .map((r) => (
                          <option key={r.playerId} value={r.playerId}>
                            {r.player.name}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
              </div>
              <button
                className="button primary"
                disabled={busy || selectedA.length < 2 || selectedB.length < 2}
                onClick={() => void savePlayingXi()}
              >
                Confirm Lineups
              </button>

              <h3>2. Conduct Toss</h3>
              <div className="form-grid">
                <label className="field">
                  <span>Toss winner</span>
                  <select
                    value={tossWinnerId}
                    onChange={(e) => setTossWinnerId(e.target.value)}
                  >
                    <option value={match.teamAId}>{match.teamA.name}</option>
                    <option value={match.teamBId}>{match.teamB.name}</option>
                  </select>
                </label>
                <label className="field">
                  <span>Decision</span>
                  <select
                    value={tossDecision}
                    onChange={(e) =>
                      setTossDecision(e.target.value as "BAT" | "BOWL")
                    }
                  >
                    <option value="BAT">Bat</option>
                    <option value="BOWL">Bowl</option>
                  </select>
                </label>
              </div>
              {firstBattingTeam ? (
                <p className="muted">
                  First Batting: <strong>{firstBattingTeam}</strong> • First
                  Bowling: <strong>{firstBowlingTeam}</strong>
                </p>
              ) : null}
              <button
                className="button primary"
                disabled={busy}
                onClick={() => void saveToss()}
              >
                Save Toss
              </button>

              <h3>3. Assign Scorer</h3>
              <div className="form-grid">
                <label className="field">
                  <span>Match Scorer</span>
                  <select
                    value={selectedScorerId}
                    onChange={(e) => setSelectedScorerId(e.target.value)}
                  >
                    <option value="">Select scorer</option>
                    {scorers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <button
                className="button primary"
                disabled={busy || !selectedScorerId}
                onClick={() => void assignSelectedScorer()}
              >
                Assign Scorer
              </button>

              <h3>4. Start First Innings</h3>
              {!readyToStart ? (
                <p className="muted">
                  Checklist:{" "}
                  {match.players.length >= 2
                    ? "✓ Lineups"
                    : "○ Confirm Lineups"}{" "}
                  • {match.tossWinnerId ? "✓ Toss" : "○ Save Toss"} •{" "}
                  {match.scorerId ? "✓ Scorer" : "○ Assign Scorer"}
                </p>
              ) : null}
              <button
                className="button primary"
                disabled={busy || !readyToStart}
                onClick={() =>
                  void act(
                    "start",
                    {},
                    "Match is LIVE! Open the scoring console.",
                  )
                }
              >
                Start Match
              </button>
            </div>
          )}

          {match.status === "INNINGS_BREAK" && match.innings.length === 1 && (
            <button
              className="button primary"
              disabled={busy}
              onClick={() => void act("start-chase")}
            >
              Start Second Innings (Chase)
            </button>
          )}
          {match.status === "INNINGS_BREAK" && match.innings.length === 2 && (
            <button
              className="button primary"
              disabled={busy}
              onClick={() => void act("complete")}
            >
              Complete Match
            </button>
          )}

          {scorecard && (
            <div className="panel stack">
              <h3>Scorecard Summary</h3>
              {(scorecard.innings && scorecard.innings.length > 0
                ? scorecard.innings
                : [
                    {
                      inningsNumber: 1,
                      battingTeamId: match.teamAId,
                      total: scorecard.total,
                      wickets: scorecard.wickets,
                      overs: scorecard.overs,
                      batters: scorecard.batters,
                      bowlers: scorecard.bowlers,
                    },
                  ]
              ).map((inn) => (
                <div key={inn.inningsNumber} className="stack">
                  <strong>
                    Innings {inn.inningsNumber}: {teamName(inn.battingTeamId)} —{" "}
                    {inn.total}/{inn.wickets} ({inn.overs} ov)
                  </strong>
                  <p className="muted">
                    Batters:{" "}
                    {inn.batters
                      .map(
                        (b) =>
                          `${playerName(b.playerId)} ${b.runs}(${b.balls})${b.out ? "" : "*"}`,
                      )
                      .join(", ") || "None"}
                  </p>
                  <p className="muted">
                    Bowlers:{" "}
                    {inn.bowlers
                      .map(
                        (b) =>
                          `${playerName(b.playerId)} ${b.overs}-${b.runs}-${b.wickets}`,
                      )
                      .join(", ") || "None"}
                  </p>
                </div>
              ))}
            </div>
          )}

          {(match.status === "COMPLETED" ||
            match.status === "PROVISIONAL" ||
            match.status === "ABANDONED") && (
            <button
              className="button primary"
              disabled={busy}
              onClick={() => void act("finalize")}
            >
              Finalize Official Result & Update Stats
            </button>
          )}
          {match.status === "FINAL" && (
            <div className="stack">
              <label className="field">
                <span>Reopen reason (admin only)</span>
                <input
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                  placeholder="Reason to reopen final result for review"
                />
              </label>
              <button
                className="button"
                disabled={busy || reopenReason.trim().length < 3}
                onClick={() => void act("reopen", { reason: reopenReason })}
              >
                Reopen for review
              </button>
            </div>
          )}
        </>
      )}
      {notice ? (
        <p className="muted" role="status">
          {notice}
        </p>
      ) : null}
      {error ? <p role="status">{error}</p> : null}
    </section>
  );
}
