"use client";

import { useCallback, useEffect, useState } from "react";

import { AppShell } from "../../components/AppShell";
import { EntityForm } from "../../components/EntityForm";
import { apiFetch, authOptions } from "../../lib/api";

type TeamListItem = {
  id: string;
  name: string;
  shortName?: string | null;
  players?: Array<{ id: string }>;
};

export default function TeamsPage() {
  const [teams, setTeams] = useState<TeamListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTeams = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiFetch<TeamListItem[]>("/teams", authOptions());
      setTeams(list);
      setError(null);
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message;
      setError(msg || "Sign in to load teams from database.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTeams();
  }, [loadTeams]);

  return (
    <AppShell>
      <main className="page stack">
        <div className="page-header">
          <div>
            <p className="eyebrow">Clubs and sides</p>
            <h1>Teams</h1>
          </div>
        </div>
        <EntityForm
          endpoint="/teams"
          submitLabel="Create team"
          onSuccess={() => void loadTeams()}
          fields={[
            { name: "name", label: "Team name" },
            { name: "shortName", label: "Short name" },
            { name: "logoUrl", label: "Logo URL" },
          ]}
        />
        {error ? (
          <p className="muted" role="status">
            {error}
          </p>
        ) : null}
        {loading ? (
          <p className="muted">Loading teams...</p>
        ) : (
          <section className="grid">
            {teams.length === 0 ? (
              <p className="muted">No teams saved yet.</p>
            ) : (
              teams.map((team) => (
                <article className="card" key={team.id}>
                  <h2>
                    {team.name}
                    {team.shortName ? ` (${team.shortName})` : ""}
                  </h2>
                  <p className="muted">
                    {team.players?.length ?? 0} squad player
                    {(team.players?.length ?? 0) === 1 ? "" : "s"}
                  </p>
                </article>
              ))
            )}
          </section>
        )}
      </main>
    </AppShell>
  );
}
