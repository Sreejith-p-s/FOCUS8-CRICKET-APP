"use client";

import { useEffect, useState } from "react";

import { apiFetch, authOptions } from "../../lib/api";

interface Tournament {
  id: string;
  name: string;
  format: string;
  status: string;
  _count?: { entries: number; fixtures: number };
}

export default function TournamentsPage() {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function loadTournaments() {
    try {
      const data = await apiFetch<Tournament[]>("/tournaments", authOptions());
      setTournaments(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error loading tournaments",
      );
    }
  }

  useEffect(() => {
    void loadTournaments();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    try {
      await apiFetch<Tournament>("/tournaments", {
        method: "POST",
        ...authOptions(),
        body: JSON.stringify({ name: name.trim(), format: "ROUND_ROBIN" }),
      });
      setName("");
      await loadTournaments();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error creating tournament",
      );
    }
  }

  return (
    <main className="mx-auto max-w-4xl p-6 space-y-6">
      <h1 className="text-2xl font-bold">Tournaments</h1>

      <form onSubmit={(e) => void handleCreate(e)} className="flex gap-2">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Tournament name (e.g. Friends Premier League)"
          className="flex-1 rounded border px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="rounded bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
        >
          Create
        </button>
      </form>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="space-y-3">
        {tournaments.length === 0 ? (
          <p className="text-sm text-gray-500">No tournaments yet.</p>
        ) : (
          tournaments.map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between rounded border p-4"
            >
              <div>
                <h2 className="font-semibold">{t.name}</h2>
                <p className="text-xs text-gray-500">
                  {t.format} · {t.status}
                </p>
              </div>
              <div className="text-xs text-gray-600">
                {t._count?.entries ?? 0} teams · {t._count?.fixtures ?? 0}{" "}
                fixtures
              </div>
            </div>
          ))
        )}
      </div>
    </main>
  );
}
