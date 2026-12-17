"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { AppShell } from "../../components/AppShell";
import { EntityForm } from "../../components/EntityForm";
import { apiFetch, authOptions } from "../../lib/api";

type PlayerListItem = {
  id: string;
  name: string;
  battingStyle?: string | null;
  bowlingStyle?: string | null;
  careerStats?: {
    matches: number;
    runs: number;
    bowlingWickets: number;
  } | null;
};

export default function PlayersPage() {
  const [players, setPlayers] = useState<PlayerListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPlayers = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiFetch<PlayerListItem[]>("/players", authOptions());
      setPlayers(list);
      setError(null);
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message;
      setError(msg || "Sign in to load players from database.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPlayers();
  }, [loadPlayers]);

  return (
    <AppShell>
      <main className="page stack">
        <div className="page-header">
          <div>
            <p className="eyebrow">Profiles</p>
            <h1>Players</h1>
          </div>
        </div>
        <EntityForm
          endpoint="/players"
          submitLabel="Create player"
          onSuccess={() => void loadPlayers()}
          fields={[
            { name: "name", label: "Player name" },
            { name: "phone", label: "Phone", type: "tel" },
            { name: "battingStyle", label: "Batting style" },
            { name: "bowlingStyle", label: "Bowling style" },
          ]}
        />
        {error ? (
          <p className="muted" role="status">
            {error}
          </p>
        ) : null}
        {loading ? (
          <p className="muted">Loading players...</p>
        ) : (
          <section className="grid">
            {players.length === 0 ? (
              <p className="muted">No players saved yet.</p>
            ) : (
              players.map((player) => (
                <Link
                  className="card"
                  href={`/players/${encodeURIComponent(player.id)}`}
                  key={player.id}
                >
                  <h2>{player.name}</h2>
                  <p className="muted">
                    {[player.battingStyle, player.bowlingStyle]
                      .filter(Boolean)
                      .join(" • ") || "Career profile"}
                  </p>
                  <p className="muted">
                    {player.careerStats
                      ? `${player.careerStats.matches} matches • ${player.careerStats.runs} runs • ${player.careerStats.bowlingWickets} wkts`
                      : "0 matches"}
                  </p>
                </Link>
              ))
            )}
          </section>
        )}
      </main>
    </AppShell>
  );
}
