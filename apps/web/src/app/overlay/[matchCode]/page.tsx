"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import { apiFetch, authOptions } from "../../../lib/api";

interface OverlayData {
  matchCode: string;
  status: string;
  battingTeam: string | null;
  score: number;
  wickets: number;
  oversText: string;
  target: number | null;
  requiredRuns: number | null;
  ballsRemaining: number | null;
}

export default function BroadcastOverlayPage() {
  const params = useParams<{ matchCode: string }>();
  const matchCode = params?.matchCode ?? "";
  const [data, setData] = useState<OverlayData | null>(null);

  useEffect(() => {
    if (!matchCode) return;
    let active = true;

    async function fetchOverlay() {
      try {
        const next = await apiFetch<OverlayData>(
          `/live/${matchCode}/overlay`,
          authOptions(),
        );
        if (active) {
          setData(next);
        }
      } catch {
        // ignore transient network errors in overlay
      }
    }

    void fetchOverlay();
    const timer = setInterval(() => void fetchOverlay(), 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [matchCode]);

  if (!data) {
    return (
      <div className="p-4 text-sm text-white bg-black/80 inline-block rounded">
        Loading overlay...
      </div>
    );
  }

  return (
    <div className="p-4">
      <div className="inline-flex items-center gap-6 rounded-lg bg-slate-900/95 px-5 py-3 text-white shadow-lg border border-slate-700">
        <div>
          <div className="text-xs uppercase tracking-wider text-emerald-400">
            {data.battingTeam ?? "Match"} · {data.status}
          </div>
          <div className="text-2xl font-bold tabular-nums">
            {data.score}/{data.wickets}{" "}
            <span className="text-base font-normal text-slate-300">
              ({data.oversText} ov)
            </span>
          </div>
        </div>
        {data.target !== null && (
          <div className="border-l border-slate-700 pl-4 text-xs text-slate-300">
            <div>Target: {data.target}</div>
            {data.requiredRuns !== null && data.ballsRemaining !== null && (
              <div>
                Need {data.requiredRuns} off {data.ballsRemaining} balls
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
