"use client";

import { Clock } from "lucide-react";
import { useEffect, useState } from "react";

export type MatchTimerProps = {
  startedAt?: string | null | undefined;
  endedAt?: string | null | undefined;
  pausedAt?: string | null | undefined;
  accumulatedPauseMs?: number | undefined;
  status?: string | undefined;
  label?: string | undefined;
};

export function formatMatchElapsed(elapsedMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function computeElapsedMs(input: {
  startedAt?: string | null | undefined;
  endedAt?: string | null | undefined;
  pausedAt?: string | null | undefined;
  accumulatedPauseMs?: number | undefined;
  status?: string | undefined;
  nowMs: number;
}): number | null {
  const startMs = input.startedAt ? Date.parse(input.startedAt) : NaN;
  if (!Number.isFinite(startMs)) return null;

  const pausedMs = input.pausedAt ? Date.parse(input.pausedAt) : NaN;
  const endedMs = input.endedAt ? Date.parse(input.endedAt) : NaN;
  let referenceMs = input.nowMs;
  if (input.status === "PAUSED" && Number.isFinite(pausedMs)) {
    referenceMs = pausedMs;
  } else if (input.status !== "LIVE" && Number.isFinite(endedMs)) {
    referenceMs = endedMs;
  }

  return Math.max(
    0,
    referenceMs - startMs - Math.max(0, input.accumulatedPauseMs ?? 0),
  );
}

export function MatchTimer({
  startedAt,
  endedAt,
  pausedAt,
  accumulatedPauseMs,
  status,
  label = "Match timer",
}: MatchTimerProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const isRunning = status === "LIVE" && Boolean(startedAt);

  useEffect(() => {
    if (!isRunning) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRunning]);

  const elapsedMs = computeElapsedMs({
    startedAt,
    endedAt,
    pausedAt,
    accumulatedPauseMs,
    status,
    nowMs,
  });

  if (elapsedMs === null) {
    return null;
  }

  const suffix =
    status === "PAUSED"
      ? " (Paused)"
      : status === "INNINGS_BREAK"
        ? " (Break)"
        : status === "COMPLETED" || status === "FINAL" || status === "ABANDONED"
          ? " (Final)"
          : "";

  return (
    <div className="score-tile" aria-label={label}>
      <strong style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <Clock size={16} aria-hidden />
        <time dateTime={startedAt ?? undefined}>
          {formatMatchElapsed(elapsedMs)}
        </time>
      </strong>
      <p className="muted">
        {label}
        {suffix}
      </p>
    </div>
  );
}
