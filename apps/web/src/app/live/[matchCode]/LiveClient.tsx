"use client";

import { Share2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";

import {
  LiveScoreHeader,
  type LiveScore,
} from "../../../components/scorecard/LiveScoreHeader";
import { API_BASE_URL, apiFetch, authOptions } from "../../../lib/api";
import { evaluateLiveRevision } from "../../../lib/live-sync";

type InningsCard = {
  inningsId: string;
  inningsNumber: number;
  battingTeamName: string;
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
  extras: {
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
    total: number;
  };
};

type ScorecardPayload = {
  innings?: InningsCard[];
};

type CommentaryItem = {
  id: string;
  inningsNumber: number;
  overNumber: number;
  ballInOver: number;
  runsBatter: number;
  extrasType: string | null;
  extrasRuns: number;
  wicketType: string | null;
};

export function LiveClient({ matchCode }: { matchCode: string }) {
  const [score, setScore] = useState<LiveScore>({ matchCode });
  const [scorecard, setScorecard] = useState<ScorecardPayload | null>(null);
  const [commentary, setCommentary] = useState<CommentaryItem[]>([]);
  const [connected, setConnected] = useState(false);
  const [syncStatus, setSyncStatus] = useState<
    "live" | "stale" | "disconnected" | "rejected"
  >("live");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<string | null>(null);
  const lastVersionRef = useRef<number | null>(null);
  const connectedRef = useRef(false);

  const refreshAll = useCallback(async () => {
    try {
      const opts = authOptions();
      const [live, sc, comm] = await Promise.all([
        apiFetch<LiveScore>(`/live/${matchCode}`, opts),
        apiFetch<ScorecardPayload>(`/live/${matchCode}/scorecard`, opts).catch(
          () => null,
        ),
        apiFetch<CommentaryItem[]>(`/live/${matchCode}/commentary`, opts).catch(
          () => [],
        ),
      ]);
      if (typeof live.version === "number") {
        lastVersionRef.current = live.version;
      }
      setScore(live);
      setScorecard(sc);
      setCommentary(comm);
      setLoadError(null);
      setSyncStatus((prev) =>
        prev === "rejected"
          ? "live"
          : connectedRef.current
            ? "live"
            : "disconnected",
      );
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      if (status === 404) {
        setSyncStatus("rejected");
        setLoadError("Match not found (404). Check the match code.");
      } else if (status === 403) {
        setSyncStatus("rejected");
        setLoadError("Private match: sign in with authorized access to view.");
      } else {
        setSyncStatus("disconnected");
        setLoadError("Unable to reach live scoreboard. Check connection.");
      }
    }
  }, [matchCode]);

  useEffect(() => {
    void refreshAll();
    const socket = io(API_BASE_URL.replace("/api/v1", ""));
    const subscribe = () => {
      connectedRef.current = true;
      setConnected(true);
      setSyncStatus("stale");
      socket.emit("match:subscribe", { matchCode });
      void refreshAll();
    };
    socket.on("connect", subscribe);
    socket.on("disconnect", () => {
      connectedRef.current = false;
      setConnected(false);
      setSyncStatus("disconnected");
    });
    const onUpdate = (payload: LiveScore) => {
      const decision = evaluateLiveRevision(
        lastVersionRef.current,
        payload.version,
      );
      if (decision === "ignore-duplicate") {
        return;
      }
      if (decision === "gap-resync") {
        setSyncStatus("stale");
        void refreshAll();
        return;
      }
      if (typeof payload.version === "number") {
        lastVersionRef.current = payload.version;
      }
      setScore(payload);
      setSyncStatus("live");
      void refreshAll();
    };
    socket.on("match:score-updated", onUpdate);
    socket.on("match:wicket", onUpdate);
    socket.on("match:innings-ended", onUpdate);
    socket.on("match:completed", onUpdate);
    socket.on("match:correction-made", onUpdate);
    return () => {
      socket.emit("match:unsubscribe", { matchCode });
      socket.disconnect();
    };
  }, [matchCode, refreshAll]);

  async function share() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopyStatus("Link copied");
    } catch {
      setCopyStatus("Unable to copy link");
    }
  }

  return (
    <div className="stack">
      {loadError ? (
        <section className="panel">
          <p role="status">{loadError}</p>
        </section>
      ) : null}

      {!loadError && syncStatus === "stale" ? (
        <section className="panel">
          <p role="status">Stale score detected — fetching fresh snapshot…</p>
        </section>
      ) : null}

      {!loadError && syncStatus === "disconnected" ? (
        <section
          className="panel row"
          style={{ justifyContent: "space-between", alignItems: "center" }}
        >
          <p role="status">
            Live socket disconnected. Use HTTP refresh if updates lag.
          </p>
          <button
            className="button"
            onClick={() => void refreshAll()}
            type="button"
          >
            Refresh
          </button>
        </section>
      ) : null}

      <LiveScoreHeader score={score} connected={connected} />

      <div className="row" style={{ gap: "0.5rem", alignItems: "center" }}>
        <button
          className="button"
          disabled={Boolean(loadError)}
          onClick={() => void share()}
          type="button"
        >
          <Share2 size={18} aria-hidden />
          Copy link
        </button>
        {copyStatus ? <span className="muted">{copyStatus}</span> : null}
      </div>

      {scorecard?.innings && scorecard.innings.length > 0 ? (
        <section className="panel stack">
          <h2>Scorecard</h2>
          {scorecard.innings.map((inn) => (
            <div key={inn.inningsId} className="panel stack">
              <h3>
                Innings {inn.inningsNumber}: {inn.battingTeamName} — {inn.total}
                /{inn.wickets} ({inn.overs} ov)
              </h3>
              <p className="muted">
                Extras: {inn.extras.total} (w {inn.extras.wides}, nb{" "}
                {inn.extras.noBalls}, b {inn.extras.byes}, lb{" "}
                {inn.extras.legByes})
              </p>
              <p className="muted">
                Batting:{" "}
                {inn.batters
                  .map(
                    (b) =>
                      `${b.playerId} ${b.runs}(${b.balls})${b.out ? "" : "*"}`,
                  )
                  .join(", ") || "None"}
              </p>
              <p className="muted">
                Bowling:{" "}
                {inn.bowlers
                  .map((b) => `${b.playerId} ${b.overs}-${b.runs}-${b.wickets}`)
                  .join(", ") || "None"}
              </p>
            </div>
          ))}
        </section>
      ) : null}

      {commentary.length > 0 ? (
        <section className="panel stack">
          <h2>Ball-by-Ball Commentary</h2>
          {commentary.slice(0, 18).map((c) => (
            <p key={c.id} className="muted">
              Inn {c.inningsNumber} • {c.overNumber}.{c.ballInOver}:{" "}
              {c.runsBatter} runs
              {c.extrasType ? ` + ${c.extrasRuns} ${c.extrasType}` : ""}
              {c.wicketType ? ` • WICKET (${c.wicketType})` : ""}
            </p>
          ))}
        </section>
      ) : null}
    </div>
  );
}
