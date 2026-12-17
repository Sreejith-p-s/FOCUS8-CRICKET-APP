"use client";

import {
  ArrowLeftRight,
  Flag,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  UserX,
  X,
} from "lucide-react";
import {
  calculateRequiredRunRate,
  calculateRunRate,
  getEligibleIncomingBatters,
} from "cricengine";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { apiFetch, authOptions } from "../../lib/api";
import { MatchTimer } from "../MatchTimer";

const runs = [0, 1, 2, 3, 4, 6];

type ExtrasType = "WIDE" | "NO_BALL" | "BYE" | "LEG_BYE";
type WicketType =
  | "BOWLED"
  | "CAUGHT"
  | "LBW"
  | "STUMPED"
  | "RUN_OUT"
  | "HIT_WICKET"
  | "RETIRED_OUT"
  | "RETIRED_HURT";

type LineupPlayer = {
  playerId: string;
  teamId: string;
  displayName?: string | null;
  player: { name: string };
};

type SnapshotShape = {
  score: number;
  wickets: number;
  legalBalls?: number;
  oversText: string;
  strikerId: string;
  nonStrikerId: string;
  bowlerId?: string | undefined;
  target?: number;
  requiredRuns?: number;
  ballsRemaining?: number;
  freeHitPending?: boolean;
  awaitingNewBatter?: boolean;
  vacantEnd?: "striker" | "nonStriker" | null;
  awaitingNewBowler?: boolean;
  previousOverBowlerId?: string | null;
  dismissedBatterIds?: string[];
  retiredHurtBatterIds?: string[];
  bowlerBalls?: Record<string, number>;
  lastOver?: string[];
  matchStartedAt?: string | null;
  inningsStartedAt?: string | null;
  pausedAt?: string | null;
  accumulatedPauseMs?: number;
  completedAt?: string | null;
};

type MatchResponse = {
  id: string;
  matchCode: string;
  status: string;
  resultMessage?: string | null;
  version?: number;
  scorerEpoch?: number;
  rulesProfile?: {
    ballsPerOver?: number;
    maxOversPerBowler?: number | null;
    allowConsecutiveOvers?: boolean;
  };
  innings?: Array<{
    id: string;
    inningsNumber: number;
    startedAt?: string | null;
    endedAt?: string | null;
  }>;
  players: LineupPlayer[];
  matchState: {
    inningsId: string;
    battingTeamId: string;
    bowlingTeamId: string;
    strikerId: string | null;
    nonStrikerId: string | null;
    bowlerId: string | null;
    score: number;
    wickets: number;
    legalBalls?: number;
    oversText: string;
    target?: number | null;
    requiredRuns?: number | null;
    ballsRemaining?: number | null;
    freeHitPending?: boolean;
    awaitingNewBatter?: boolean;
    vacantEnd?: string | null;
    snapshot?: SnapshotShape | null;
  } | null;
};

export function ScoringConsole({ matchId }: { matchId: string }) {
  const [pending, setPending] = useState(false);
  const [sending, setSending] = useState(false);
  const [writeStatus, setWriteStatus] = useState<
    "idle" | "pending" | "rejected" | "stale" | "disconnected"
  >("idle");
  const pendingKey = `cricket:pending:${matchId}`;
  const [matchStatus, setMatchStatus] = useState<string>("LIVE");
  const [resultMessage, setResultMessage] = useState<string | null>(null);
  const [matchStartedAt, setMatchStartedAt] = useState<string | null>(null);
  const [matchEndedAt, setMatchEndedAt] = useState<string | null>(null);
  const [matchCode, setMatchCode] = useState<string>("");
  const [lineup, setLineup] = useState<LineupPlayer[]>([]);
  const [battingTeamId, setBattingTeamId] = useState("");
  const [bowlingTeamId, setBowlingTeamId] = useState("");
  const [inningsId, setInningsId] = useState("");
  const [matchVersion, setMatchVersion] = useState<number | undefined>(
    undefined,
  );
  const [scorerEpoch, setScorerEpoch] = useState<number | undefined>(undefined);
  const [ballsPerOver, setBallsPerOver] = useState(6);
  const [maxOversPerBowler, setMaxOversPerBowler] = useState<number | null>(
    null,
  );
  const [allowConsecutiveOvers, setAllowConsecutiveOvers] = useState(false);

  const [strikerId, setStrikerId] = useState("");
  const [nonStrikerId, setNonStrikerId] = useState("");
  const [bowlerId, setBowlerId] = useState("");
  const [newBatterId, setNewBatterId] = useState("");

  const [message, setMessage] = useState<string | null>(null);
  const [latest, setLatest] = useState<SnapshotShape | null>(null);

  // Modal controls
  const [showExtrasModal, setShowExtrasModal] = useState(false);
  const [showWicketModal, setShowWicketModal] = useState(false);
  const [confirmEndInnings, setConfirmEndInnings] = useState(false);

  // Extras state
  const [selectedExtrasType, setSelectedExtrasType] =
    useState<ExtrasType>("WIDE");
  const [extrasRuns, setExtrasRuns] = useState(1);
  const [extrasBatterRuns, setExtrasBatterRuns] = useState(0);
  const [associatedType, setAssociatedType] = useState<"" | "BYE" | "LEG_BYE">(
    "",
  );
  const [associatedRuns, setAssociatedRuns] = useState(0);

  // Wicket state
  const [selectedWicketType, setSelectedWicketType] =
    useState<WicketType>("BOWLED");
  const [outPlayerId, setOutPlayerId] = useState("");
  const [fielderId, setFielderId] = useState("");
  const [wicketRunsBatter, setWicketRunsBatter] = useState(0);

  const applySnapshot = useCallback((snap: SnapshotShape) => {
    setLatest(snap);
    setStrikerId(snap.strikerId ?? "");
    setNonStrikerId(snap.nonStrikerId ?? "");
    if (snap.bowlerId && !snap.awaitingNewBowler) {
      setBowlerId(snap.bowlerId);
    } else if (snap.awaitingNewBowler) {
      setBowlerId("");
    }
    setNewBatterId("");
  }, []);

  const loadMatch = useCallback(async () => {
    const match = await apiFetch<MatchResponse>(
      `/matches/${matchId}`,
      authOptions(),
    );
    setMatchStatus(match.status);
    setResultMessage(match.resultMessage ?? null);
    setMatchCode(match.matchCode);
    setLineup(match.players);
    const firstInnings = match.innings?.[0];
    const currentInnings =
      match.innings?.find((inn) => inn.id === match.matchState?.inningsId) ??
      match.innings?.[match.innings.length - 1];
    const snapObj = match.matchState?.snapshot;
    setMatchStartedAt(
      (typeof snapObj?.matchStartedAt === "string"
        ? snapObj.matchStartedAt
        : firstInnings?.startedAt) ?? null,
    );
    setMatchEndedAt(
      (typeof snapObj?.completedAt === "string"
        ? snapObj.completedAt
        : currentInnings?.endedAt) ?? null,
    );
    if (typeof match.version === "number") setMatchVersion(match.version);
    if (typeof match.scorerEpoch === "number")
      setScorerEpoch(match.scorerEpoch);
    if (match.rulesProfile?.ballsPerOver)
      setBallsPerOver(match.rulesProfile.ballsPerOver);
    setMaxOversPerBowler(match.rulesProfile?.maxOversPerBowler ?? null);
    setAllowConsecutiveOvers(
      match.rulesProfile?.allowConsecutiveOvers === true,
    );

    const state = match.matchState;
    if (!state) {
      setMessage("Start this match before scoring.");
      return;
    }
    setInningsId(state.inningsId);
    setBattingTeamId(state.battingTeamId);
    setBowlingTeamId(state.bowlingTeamId);

    const snap: SnapshotShape = {
      ...(state.snapshot ?? {
        score: state.score,
        wickets: state.wickets,
        oversText: state.oversText,
        strikerId: state.strikerId ?? "",
        nonStrikerId: state.nonStrikerId ?? "",
      }),
      score: state.score,
      wickets: state.wickets,
      legalBalls: state.legalBalls ?? state.snapshot?.legalBalls ?? 0,
      oversText: state.oversText,
      strikerId: state.strikerId ?? state.snapshot?.strikerId ?? "",
      nonStrikerId: state.nonStrikerId ?? state.snapshot?.nonStrikerId ?? "",
      bowlerId: state.bowlerId ?? state.snapshot?.bowlerId,
      freeHitPending:
        state.freeHitPending ?? state.snapshot?.freeHitPending ?? false,
      awaitingNewBatter:
        state.awaitingNewBatter ?? state.snapshot?.awaitingNewBatter ?? false,
      vacantEnd:
        (state.vacantEnd as "striker" | "nonStriker" | null) ??
        state.snapshot?.vacantEnd ??
        null,
      ...(state.target != null ? { target: state.target } : {}),
      ...(state.requiredRuns != null
        ? { requiredRuns: state.requiredRuns }
        : {}),
      ...(state.ballsRemaining != null
        ? { ballsRemaining: state.ballsRemaining }
        : {}),
    };
    applySnapshot(snap);
  }, [applySnapshot, matchId]);

  useEffect(() => {
    setPending(localStorage.getItem(pendingKey) !== null);
    void loadMatch().catch(() =>
      setMessage("Unable to load match. Check your login and connection."),
    );
  }, [loadMatch, pendingKey]);

  const playerName = (id: string) => {
    if (!id) return "-";
    const found = lineup.find((p) => p.playerId === id);
    return found?.displayName || found?.player.name || id;
  };

  async function submitBallEvent(payload: {
    inningsId: string;
    strikerId: string;
    nonStrikerId: string;
    bowlerId: string;
    runsBatter: number;
    extrasType: ExtrasType | null;
    extrasRuns: number;
    associatedExtrasType?: "BYE" | "LEG_BYE" | null;
    associatedExtrasRuns?: number;
    newBatterId?: string;
    wicket: {
      type: WicketType;
      outPlayerId: string;
      fielderId?: string;
    } | null;
  }) {
    if (matchStatus !== "LIVE") {
      setMessage(`Match is ${matchStatus}. Resume or start innings to score.`);
      return;
    }
    if (sending || localStorage.getItem(pendingKey)) {
      setMessage("Resolve the pending delivery before recording another.");
      return;
    }
    if (latest?.awaitingNewBatter && !newBatterId) {
      setMessage(
        "Select the incoming batsman before recording the next delivery.",
      );
      return;
    }
    const command = JSON.stringify({
      ...payload,
      ...(latest?.awaitingNewBatter && newBatterId ? { newBatterId } : {}),
      commandId: crypto.randomUUID(),
      ...(typeof matchVersion === "number"
        ? { expectedVersion: matchVersion }
        : {}),
      ...(typeof scorerEpoch === "number" ? { scorerEpoch } : {}),
    });
    try {
      localStorage.setItem(pendingKey, command);
    } catch {
      setMessage("Unable to save the delivery locally. Nothing was submitted.");
      return;
    }
    setPending(true);
    await sendPending(command);
  }

  async function sendPending(command: string) {
    if (sending) return;
    setSending(true);
    setWriteStatus("pending");
    try {
      const result = await apiFetch<{
        matchVersion?: number;
        matchState: SnapshotShape & {
          status?: string;
          isInningsComplete?: boolean;
        };
      }>(`/matches/${matchId}/score-ball`, {
        method: "POST",
        ...authOptions(),
        body: command,
      });
      if (typeof result.matchVersion === "number") {
        setMatchVersion(result.matchVersion);
      }
      applySnapshot(result.matchState);
      if (result.matchState.isInningsComplete) {
        await loadMatch();
      }
      setMessage("Ball recorded successfully");
      setWriteStatus("idle");
      localStorage.removeItem(pendingKey);
      setPending(false);
    } catch (err: unknown) {
      const errorObj = err as { message?: string | string[]; status?: number };
      if (errorObj.status === 409) {
        setWriteStatus("stale");
      } else if (
        errorObj.status === 400 ||
        errorObj.status === 403 ||
        errorObj.status === 422
      ) {
        setWriteStatus("rejected");
        localStorage.removeItem(pendingKey);
        setPending(false);
      } else if (typeof errorObj.status !== "number") {
        setWriteStatus("disconnected");
      } else {
        setWriteStatus("rejected");
      }
      const msg = Array.isArray(errorObj.message)
        ? errorObj.message.join(", ")
        : errorObj.message;
      setMessage(msg || "Score not recorded");
    } finally {
      setSending(false);
    }
  }

  async function scoreRun(runsBatter: number) {
    if (!inningsId || !strikerId || !nonStrikerId || !bowlerId) {
      setMessage("Please select Striker, Non-striker, and Bowler.");
      return;
    }
    await submitBallEvent({
      inningsId,
      strikerId,
      nonStrikerId,
      bowlerId,
      runsBatter,
      extrasType: null,
      extrasRuns: 0,
      wicket: null,
    });
  }

  async function handleExtrasSubmit() {
    if (!inningsId || !strikerId || !nonStrikerId || !bowlerId) {
      setMessage("Please select Striker, Non-striker, and Bowler.");
      return;
    }
    await submitBallEvent({
      inningsId,
      strikerId,
      nonStrikerId,
      bowlerId,
      runsBatter:
        selectedExtrasType === "NO_BALL" && !associatedType
          ? extrasBatterRuns
          : 0,
      extrasType: selectedExtrasType,
      extrasRuns,
      ...(selectedExtrasType === "NO_BALL" &&
      associatedType &&
      associatedRuns > 0
        ? {
            associatedExtrasType: associatedType,
            associatedExtrasRuns: associatedRuns,
          }
        : {}),
      wicket: null,
    });
    setShowExtrasModal(false);
  }

  async function handleWicketSubmit() {
    if (!inningsId || !strikerId || !nonStrikerId || !bowlerId) {
      setMessage("Please select Striker, Non-striker, and Bowler.");
      return;
    }
    const targetOutPlayer = outPlayerId || strikerId;
    await submitBallEvent({
      inningsId,
      strikerId,
      nonStrikerId,
      bowlerId,
      runsBatter: wicketRunsBatter,
      extrasType: null,
      extrasRuns: 0,
      wicket: {
        type: selectedWicketType,
        outPlayerId: targetOutPlayer,
        ...(fielderId ? { fielderId } : {}),
      },
    });
    setShowWicketModal(false);
  }

  async function undo() {
    if (pending || sending || localStorage.getItem(pendingKey)) {
      setMessage("Resolve the pending delivery before undo.");
      return;
    }
    try {
      await apiFetch(`/matches/${matchId}/undo-last-ball`, {
        method: "POST",
        ...authOptions(),
        body: JSON.stringify({
          ...(typeof matchVersion === "number"
            ? { expectedVersion: matchVersion }
            : {}),
          ...(typeof scorerEpoch === "number" ? { scorerEpoch } : {}),
        }),
      });
      await loadMatch();
      setWriteStatus("idle");
      setMessage("Undo recorded and state rebuilt.");
    } catch (err: unknown) {
      const errorObj = err as { message?: string; status?: number };
      if (errorObj.status === 409) setWriteStatus("stale");
      else if (typeof errorObj.status === "number") setWriteStatus("rejected");
      else setWriteStatus("disconnected");
      setMessage(errorObj.message || "Undo failed");
    }
  }

  async function swapStrike() {
    try {
      const res = await apiFetch<{
        strikerId: string;
        nonStrikerId: string;
        matchVersion: number;
      }>(`/matches/${matchId}/swap-strike`, {
        method: "POST",
        ...authOptions(),
        body: JSON.stringify({ reason: "Manual strike correction by scorer" }),
      });
      setStrikerId(res.strikerId);
      setNonStrikerId(res.nonStrikerId);
      setMatchVersion(res.matchVersion);
      setMessage("Strike swapped (audited).");
    } catch (err: unknown) {
      const errorObj = err as { message?: string };
      setMessage(errorObj.message || "Swap strike failed");
    }
  }

  async function togglePause() {
    try {
      if (matchStatus === "LIVE") {
        await apiFetch(`/matches/${matchId}/pause`, {
          method: "POST",
          ...authOptions(),
          body: JSON.stringify({ reason: "Paused from scoring console" }),
        });
        setMessage("Match paused. State preserved.");
      } else if (matchStatus === "PAUSED") {
        await apiFetch(`/matches/${matchId}/resume`, {
          method: "POST",
          ...authOptions(),
          body: JSON.stringify({}),
        });
        setMessage("Match resumed.");
      }
      await loadMatch();
    } catch (err: unknown) {
      const errorObj = err as { message?: string };
      setMessage(errorObj.message || "Pause/resume failed");
    }
  }

  async function endInnings(reason?: string) {
    if (sending) return;
    setSending(true);
    setConfirmEndInnings(false);
    try {
      const res = await apiFetch<{
        status?: string;
        matchVersion?: number;
      }>(`/matches/${matchId}/end-innings`, {
        method: "POST",
        ...authOptions(),
        body: JSON.stringify({
          ...(reason ? { reason } : {}),
          ...(typeof matchVersion === "number"
            ? { expectedVersion: matchVersion }
            : {}),
          ...(typeof scorerEpoch === "number" ? { scorerEpoch } : {}),
        }),
      });
      if (typeof res.matchVersion === "number") {
        setMatchVersion(res.matchVersion);
      }
      await loadMatch();
      setWriteStatus("idle");
      setMessage(
        res.status === "COMPLETED"
          ? "Innings ended and match completed."
          : "Innings ended. Start the next innings from Match Lifecycle.",
      );
    } catch (err: unknown) {
      const errorObj = err as { message?: string | string[]; status?: number };
      if (errorObj.status === 409) {
        setWriteStatus("stale");
      } else if (typeof errorObj.status === "number") {
        setWriteStatus("rejected");
      } else {
        setWriteStatus("disconnected");
      }
      const msg = Array.isArray(errorObj.message)
        ? errorObj.message.join(", ")
        : errorObj.message;
      setMessage(msg || "Unable to end innings");
    } finally {
      setSending(false);
    }
  }

  const { eligibleBatters, eligibleIncomingBatters } =
    getEligibleIncomingBatters({
      lineup,
      battingTeamId,
      strikerId,
      nonStrikerId,
      dismissedBatterIds: latest?.dismissedBatterIds ?? [],
    });
  const bowlingSquad = lineup.filter((p) => p.teamId === bowlingTeamId);
  const bowlerBallsMap = latest?.bowlerBalls ?? {};
  const maxBowlerBalls =
    maxOversPerBowler !== null && maxOversPerBowler > 0
      ? maxOversPerBowler * ballsPerOver
      : null;

  const legalBallsUsed = latest?.legalBalls ?? 0;
  const computedCrr = calculateRunRate(
    latest?.score ?? 0,
    legalBallsUsed,
    ballsPerOver,
  );
  const crr = computedCrr !== null ? computedCrr.toFixed(2) : "0.00";
  const computedRrr =
    latest?.target != null
      ? calculateRequiredRunRate(
          latest.requiredRuns ?? 0,
          latest.ballsRemaining ?? 0,
          ballsPerOver,
        )
      : null;
  const rrr = computedRrr !== null ? computedRrr.toFixed(2) : null;

  const scoringDisabled =
    matchStatus !== "LIVE" ||
    sending ||
    Boolean(latest?.awaitingNewBatter && !newBatterId) ||
    !bowlerId ||
    !strikerId ||
    !nonStrikerId;

  return (
    <div className="stack">
      {pending && (
        <section className="panel stack">
          <p role="status">
            {writeStatus === "stale"
              ? "Stale match version or scorer epoch: refresh the match before retrying or discarding."
              : writeStatus === "disconnected"
                ? "Disconnected: delivery saved locally. Retry once connection returns."
                : "Pending: delivery is awaiting server confirmation. Do not score on another device until resolved."}
          </p>
          <div className="row" style={{ gap: "0.5rem", flexWrap: "wrap" }}>
            <button
              className="button primary"
              disabled={sending}
              onClick={() => {
                const command = localStorage.getItem(pendingKey);
                if (command) void sendPending(command);
              }}
              type="button"
            >
              Retry pending delivery
            </button>
            <button
              className="button"
              disabled={sending}
              onClick={() => {
                void loadMatch().then(() => {
                  setWriteStatus("idle");
                  setMessage("Match refreshed from server.");
                });
              }}
              type="button"
            >
              Refresh server state
            </button>
            {writeStatus === "stale" && (
              <button
                className="button"
                disabled={sending}
                onClick={() => {
                  localStorage.removeItem(pendingKey);
                  setPending(false);
                  setWriteStatus("idle");
                }}
                type="button"
              >
                Discard queued delivery
              </button>
            )}
          </div>
        </section>
      )}

      {!pending && writeStatus === "rejected" && message ? (
        <section className="panel">
          <p role="alert">Rejected: {message}</p>
        </section>
      ) : null}

      {!pending && writeStatus === "stale" ? (
        <section
          className="panel row"
          style={{ justifyContent: "space-between", alignItems: "center" }}
        >
          <p role="alert">
            Stale state detected (version/epoch conflict). Refresh before
            scoring.
          </p>
          <button
            className="button primary"
            onClick={() => {
              void loadMatch().then(() => setWriteStatus("idle"));
            }}
            type="button"
          >
            Refresh
          </button>
        </section>
      ) : null}

      {matchStatus !== "LIVE" && (
        <section className="panel stack">
          <p>
            Match status: <strong>{matchStatus}</strong>
            {resultMessage ? (
              <>
                {" "}
                • Result: <strong>{resultMessage}</strong>
              </>
            ) : matchStatus === "INNINGS_BREAK" ? (
              " • Innings complete! Start the 2nd innings from Match Lifecycle."
            ) : null}
          </p>
          <div className="row" style={{ gap: "0.5rem", flexWrap: "wrap" }}>
            {matchStatus === "PAUSED" && (
              <button
                className="button primary"
                type="button"
                onClick={() => void togglePause()}
              >
                <Play size={16} aria-hidden />
                Resume Match
              </button>
            )}
            <Link className="button primary" href={`/matches/${matchId}`}>
              Manage Match Lifecycle (Innings / Finalize)
            </Link>
            {matchCode ? (
              <Link className="button" href={`/live/${matchCode}`}>
                Public Scoreboard
              </Link>
            ) : null}
          </div>
        </section>
      )}

      <section className="panel stack">
        <div className="score-strip">
          <div className="score-tile">
            <span className="score-value">
              {latest?.score ?? 0}/{latest?.wickets ?? 0}
            </span>
            <span className="muted">
              Live score {latest?.freeHitPending ? "• FREE HIT" : ""}
            </span>
          </div>
          <div className="score-tile">
            <strong>{latest?.oversText ?? "0.0"}</strong>
            <p className="muted">Overs (CRR {crr})</p>
          </div>
          <div className="score-tile">
            <strong>{playerName(strikerId)} *</strong>
            <p className="muted">Non-striker: {playerName(nonStrikerId)}</p>
          </div>
          <div className="score-tile">
            <strong>{playerName(bowlerId)}</strong>
            <p className="muted">Bowler</p>
          </div>
          <MatchTimer
            startedAt={latest?.matchStartedAt ?? matchStartedAt}
            endedAt={latest?.completedAt ?? matchEndedAt}
            pausedAt={latest?.pausedAt}
            accumulatedPauseMs={latest?.accumulatedPauseMs}
            status={matchStatus}
            label="Match time"
          />
        </div>
        {latest?.target != null && (
          <p className="muted">
            Target: <strong>{latest.target}</strong> • Need{" "}
            <strong>{latest.requiredRuns ?? 0}</strong> off{" "}
            <strong>{latest.ballsRemaining ?? 0}</strong> balls
            {rrr ? ` • RRR: ${rrr}` : ""}
          </p>
        )}
        {latest?.lastOver && latest.lastOver.length > 0 && (
          <p className="muted">
            This over: <strong>{latest.lastOver.join("  •  ")}</strong>
          </p>
        )}
      </section>

      {latest?.awaitingNewBatter && (
        <section className="panel stack">
          <h3>
            Select Incoming Batsman (
            {latest.vacantEnd === "nonStriker" ? "Non-striker" : "Striker"} end)
          </h3>
          {eligibleIncomingBatters.length > 0 ? (
            <label className="field">
              <span>Eligible batters</span>
              <select
                value={newBatterId}
                onChange={(e) => setNewBatterId(e.target.value)}
              >
                <option value="">Choose incoming batsman</option>
                {eligibleIncomingBatters.map((p) => (
                  <option key={p.playerId} value={p.playerId}>
                    {p.displayName || p.player.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="stack">
              <p role="status">
                No eligible incoming batsmen remain in the batting squad.
              </p>
              <div>
                <button
                  className="button danger"
                  type="button"
                  disabled={sending}
                  onClick={() =>
                    void endInnings("No eligible incoming batsmen remaining")
                  }
                >
                  <Flag size={18} aria-hidden />
                  End Innings (No Batsmen Left)
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {latest?.awaitingNewBowler && (
        <section className="panel">
          <p>
            <strong>Over completed!</strong> Select the next bowler below
            (consecutive overs disallowed).
          </p>
        </section>
      )}

      <section className="panel form-grid">
        <label className="field">
          <span>Striker</span>
          <select
            value={strikerId}
            disabled={Boolean(latest?.awaitingNewBatter)}
            onChange={(event) => setStrikerId(event.target.value)}
          >
            <option value="">Select batter</option>
            {eligibleBatters
              .filter((p) => p.playerId !== nonStrikerId)
              .map((p) => (
                <option key={p.playerId} value={p.playerId}>
                  {p.displayName || p.player.name}
                </option>
              ))}
          </select>
        </label>
        <label className="field">
          <span>Non-striker</span>
          <select
            value={nonStrikerId}
            disabled={Boolean(latest?.awaitingNewBatter)}
            onChange={(event) => setNonStrikerId(event.target.value)}
          >
            <option value="">Select batter</option>
            {eligibleBatters
              .filter((p) => p.playerId !== strikerId)
              .map((p) => (
                <option key={p.playerId} value={p.playerId}>
                  {p.displayName || p.player.name}
                </option>
              ))}
          </select>
        </label>
        <label className="field">
          <span>Bowler</span>
          <select
            value={bowlerId}
            onChange={(event) => setBowlerId(event.target.value)}
          >
            <option value="">Select bowler</option>
            {bowlingSquad.map((p) => {
              const bowled = bowlerBallsMap[p.playerId] ?? 0;
              const quotaFull =
                maxBowlerBalls !== null && bowled >= maxBowlerBalls;
              const consecutive =
                !allowConsecutiveOvers &&
                Boolean(latest?.awaitingNewBowler) &&
                latest?.previousOverBowlerId === p.playerId;
              return (
                <option
                  key={p.playerId}
                  value={p.playerId}
                  disabled={quotaFull || consecutive}
                >
                  {p.displayName || p.player.name}
                  {quotaFull
                    ? " (Quota full)"
                    : consecutive
                      ? " (Prev over)"
                      : ""}
                </option>
              );
            })}
          </select>
        </label>
      </section>

      <section className="panel">
        <div className="runs-grid">
          {runs.map((run) => (
            <button
              className="run-button"
              key={run}
              disabled={scoringDisabled}
              onClick={() => void scoreRun(run)}
              type="button"
            >
              {run}
            </button>
          ))}
        </div>
      </section>

      <section className="toolbar" style={{ flexWrap: "wrap" }}>
        <button
          className="button"
          type="button"
          disabled={scoringDisabled}
          onClick={() => setShowExtrasModal(true)}
        >
          <ShieldAlert size={18} aria-hidden />
          Extras
        </button>
        <button
          className="button danger"
          type="button"
          disabled={scoringDisabled}
          onClick={() => {
            setOutPlayerId(strikerId);
            setShowWicketModal(true);
          }}
        >
          <UserX size={18} aria-hidden />
          Wicket
        </button>
        <button
          className="button"
          type="button"
          disabled={matchStatus !== "LIVE"}
          onClick={() => void swapStrike()}
        >
          <ArrowLeftRight size={18} aria-hidden />
          Swap Strike
        </button>
        <button
          className="button"
          type="button"
          disabled={matchStatus !== "LIVE" && matchStatus !== "PAUSED"}
          onClick={() => void togglePause()}
        >
          {matchStatus === "PAUSED" ? (
            <Play size={18} aria-hidden />
          ) : (
            <Pause size={18} aria-hidden />
          )}
          {matchStatus === "PAUSED" ? "Resume" : "Pause"}
        </button>
        {confirmEndInnings ? (
          <>
            <button
              className="button danger"
              type="button"
              disabled={sending}
              onClick={() => void endInnings("Innings ended by scorer")}
            >
              <Flag size={18} aria-hidden />
              Confirm End Innings
            </button>
            <button
              className="button"
              type="button"
              disabled={sending}
              onClick={() => setConfirmEndInnings(false)}
            >
              Cancel
            </button>
          </>
        ) : (
          <button
            className="button"
            type="button"
            disabled={
              sending || (matchStatus !== "LIVE" && matchStatus !== "PAUSED")
            }
            onClick={() => setConfirmEndInnings(true)}
          >
            <Flag size={18} aria-hidden />
            End Innings
          </button>
        )}
        <button
          className="button danger"
          type="button"
          onClick={() => void undo()}
        >
          <RotateCcw size={18} aria-hidden />
          Undo
        </button>
      </section>

      {message ? (
        <p
          className="muted"
          role="status"
          style={{ marginTop: "8px", fontWeight: 500 }}
        >
          {message}
        </p>
      ) : null}

      {/* Extras Modal */}
      {showExtrasModal ? (
        <div className="modal-overlay" style={modalOverlayStyle}>
          <div className="modal-content panel" style={modalContentStyle}>
            <div style={modalHeaderStyle}>
              <h3>Record Extra</h3>
              <button
                type="button"
                onClick={() => setShowExtrasModal(false)}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                <X size={20} />
              </button>
            </div>
            <div className="stack" style={{ gap: "12px" }}>
              <label className="field">
                <span>Extra Type</span>
                <select
                  value={selectedExtrasType}
                  onChange={(e) =>
                    setSelectedExtrasType(e.target.value as ExtrasType)
                  }
                  style={selectStyle}
                >
                  <option value="WIDE">Wide</option>
                  <option value="NO_BALL">No Ball</option>
                  <option value="BYE">Bye</option>
                  <option value="LEG_BYE">Leg Bye</option>
                </select>
              </label>

              <label className="field">
                <span>Extra Runs</span>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={extrasRuns}
                  onChange={(e) => setExtrasRuns(Number(e.target.value))}
                />
              </label>

              {selectedExtrasType === "NO_BALL" ? (
                <>
                  <label className="field">
                    <span>Associated Byes / Leg-Byes</span>
                    <select
                      value={associatedType}
                      onChange={(e) =>
                        setAssociatedType(
                          e.target.value as "" | "BYE" | "LEG_BYE",
                        )
                      }
                      style={selectStyle}
                    >
                      <option value="">None (Runs off bat)</option>
                      <option value="BYE">Byes</option>
                      <option value="LEG_BYE">Leg Byes</option>
                    </select>
                  </label>
                  {associatedType ? (
                    <label className="field">
                      <span>Associated Runs</span>
                      <input
                        type="number"
                        min={1}
                        max={6}
                        value={associatedRuns}
                        onChange={(e) =>
                          setAssociatedRuns(Number(e.target.value))
                        }
                      />
                    </label>
                  ) : (
                    <label className="field">
                      <span>Batter Runs (Off No Ball)</span>
                      <input
                        type="number"
                        min={0}
                        max={6}
                        value={extrasBatterRuns}
                        onChange={(e) =>
                          setExtrasBatterRuns(Number(e.target.value))
                        }
                      />
                    </label>
                  )}
                </>
              ) : null}

              <div style={{ display: "flex", gap: "8px", marginTop: "12px" }}>
                <button
                  className="button primary"
                  type="button"
                  onClick={() => void handleExtrasSubmit()}
                >
                  Submit Extra
                </button>
                <button
                  className="button secondary"
                  type="button"
                  onClick={() => setShowExtrasModal(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Wicket Modal */}
      {showWicketModal ? (
        <div className="modal-overlay" style={modalOverlayStyle}>
          <div className="modal-content panel" style={modalContentStyle}>
            <div style={modalHeaderStyle}>
              <h3>Record Wicket</h3>
              <button
                type="button"
                onClick={() => setShowWicketModal(false)}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                <X size={20} />
              </button>
            </div>
            <div className="stack" style={{ gap: "12px" }}>
              <label className="field">
                <span>Dismissal Type</span>
                <select
                  value={selectedWicketType}
                  onChange={(e) =>
                    setSelectedWicketType(e.target.value as WicketType)
                  }
                  style={selectStyle}
                >
                  <option value="BOWLED">Bowled</option>
                  <option value="CAUGHT">Caught</option>
                  <option value="LBW">LBW</option>
                  <option value="STUMPED">Stumped</option>
                  <option value="RUN_OUT">Run Out</option>
                  <option value="HIT_WICKET">Hit Wicket</option>
                  <option value="RETIRED_OUT">Retired Out</option>
                  <option value="RETIRED_HURT">Retired Hurt</option>
                </select>
              </label>

              <label className="field">
                <span>Dismissed Batter</span>
                <select
                  value={outPlayerId || strikerId}
                  onChange={(e) => setOutPlayerId(e.target.value)}
                  style={selectStyle}
                >
                  {strikerId ? (
                    <option value={strikerId}>
                      Striker: {playerName(strikerId)}
                    </option>
                  ) : null}
                  {nonStrikerId ? (
                    <option value={nonStrikerId}>
                      Non-striker: {playerName(nonStrikerId)}
                    </option>
                  ) : null}
                </select>
              </label>

              {["CAUGHT", "STUMPED", "RUN_OUT"].includes(selectedWicketType) ? (
                <label className="field">
                  <span>Fielder</span>
                  <select
                    value={fielderId}
                    onChange={(e) => setFielderId(e.target.value)}
                    style={selectStyle}
                  >
                    <option value="">Select fielder (optional)</option>
                    {bowlingSquad.map((p) => (
                      <option key={p.playerId} value={p.playerId}>
                        {p.displayName || p.player.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              {selectedWicketType === "RUN_OUT" ? (
                <label className="field">
                  <span>Batter Runs Completed</span>
                  <input
                    type="number"
                    min={0}
                    max={6}
                    value={wicketRunsBatter}
                    onChange={(e) =>
                      setWicketRunsBatter(Number(e.target.value))
                    }
                  />
                </label>
              ) : null}

              <div style={{ display: "flex", gap: "8px", marginTop: "12px" }}>
                <button
                  className="button danger"
                  type="button"
                  onClick={() => void handleWicketSubmit()}
                >
                  Submit Wicket
                </button>
                <button
                  className="button secondary"
                  type="button"
                  onClick={() => setShowWicketModal(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const modalOverlayStyle = {
  position: "fixed" as const,
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  backgroundColor: "rgba(0, 0, 0, 0.5)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  zIndex: 1000,
};

const modalContentStyle = {
  width: "90%",
  maxWidth: "420px",
  padding: "20px",
  borderRadius: "8px",
  backgroundColor: "var(--color-bg, #ffffff)",
};

const modalHeaderStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  marginBottom: "16px",
};

const selectStyle = {
  padding: "8px 12px",
  borderRadius: "6px",
  border: "1px solid var(--color-border, #ccc)",
  width: "100%",
};
