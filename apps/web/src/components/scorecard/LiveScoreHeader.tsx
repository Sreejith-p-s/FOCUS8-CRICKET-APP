import { Wifi, WifiOff } from "lucide-react";

import { MatchTimer } from "../MatchTimer";

export type LiveScore = {
  matchCode: string;
  status?: string;
  resultMessage?: string | null;
  version?: number;
  publishedRevision?: number;
  updatedAt?: string;
  startedAt?: string | null;
  inningsStartedAt?: string | null;
  endedAt?: string | null;
  pausedAt?: string | null;
  accumulatedPauseMs?: number;
  teamA?: { id: string; name: string; shortName?: string | null };
  teamB?: { id: string; name: string; shortName?: string | null };
  battingTeam?: string | null;
  score?: number;
  wickets?: number;
  oversText?: string;
  target?: number | null;
  requiredRuns?: number | null;
  ballsRemaining?: number | null;
};

export function LiveScoreHeader({
  score,
  connected = true,
}: {
  score: LiveScore;
  connected?: boolean;
}) {
  const title =
    score.teamA && score.teamB
      ? `${score.teamA.name} vs ${score.teamB.name}`
      : (score.battingTeam ?? score.matchCode);

  return (
    <section className="panel stack">
      <div className="page-header">
        <div>
          <p className="eyebrow">
            <span className="status-dot" /> {score.status ?? "LOADING"}
          </p>
          <h1>{title}</h1>
          <p className="muted">
            {score.matchCode}
            {score.battingTeam ? ` • Batting: ${score.battingTeam}` : ""}
            {score.updatedAt
              ? ` • Updated ${new Date(score.updatedAt).toLocaleTimeString()}`
              : ""}
          </p>
          {score.resultMessage ? (
            <p>
              <strong>{score.resultMessage}</strong>
            </p>
          ) : null}
        </div>
        {connected ? (
          <Wifi aria-label="Connected" />
        ) : (
          <WifiOff aria-label="Disconnected" />
        )}
      </div>
      <div className="score-strip">
        <div className="score-tile">
          <span className="score-value">
            {score.score ?? 0}/{score.wickets ?? 0}
          </span>
          <span className="muted">Score</span>
        </div>
        <div className="score-tile">
          <strong>{score.oversText ?? "0.0"}</strong>
          <p className="muted">Overs</p>
        </div>
        <div className="score-tile">
          <strong>{score.target ?? "-"}</strong>
          <p className="muted">Target</p>
        </div>
        <div className="score-tile">
          <strong>
            {score.requiredRuns ?? "-"}
            {score.ballsRemaining != null ? ` (${score.ballsRemaining}b)` : ""}
          </strong>
          <p className="muted">Need</p>
        </div>
        <MatchTimer
          startedAt={score.startedAt}
          endedAt={score.endedAt}
          pausedAt={score.pausedAt}
          accumulatedPauseMs={score.accumulatedPauseMs}
          status={score.status}
          label="Match time"
        />
      </div>
    </section>
  );
}
