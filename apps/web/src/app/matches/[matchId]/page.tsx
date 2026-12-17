import { Radio } from "lucide-react";
import Link from "next/link";

import { AppShell } from "../../../components/AppShell";
import { MatchLifecycle } from "../../../components/MatchLifecycle";

export default async function MatchPage({
  params,
}: {
  params: Promise<{ matchId: string }>;
}) {
  const { matchId } = await params;
  return (
    <AppShell>
      <main className="page stack">
        <div className="page-header">
          <div>
            <p className="eyebrow">Match</p>
            <h1>{matchId}</h1>
            <p className="muted">Ready for toss, playing XI, and scoring.</p>
          </div>
          <div className="toolbar">
            <Link className="button primary" href={`/matches/${matchId}/score`}>
              <Radio size={18} aria-hidden />
              Score
            </Link>
          </div>
        </div>
        <MatchLifecycle matchId={matchId} />
        <section className="grid">
          <article className="panel">
            <h2>Teams</h2>
            <p className="muted">Playing XI appears after selection.</p>
          </article>
          <article className="panel">
            <h2>Toss</h2>
            <p className="muted">Winner and decision appear after update.</p>
          </article>
          <article className="panel">
            <h2>State</h2>
            <p className="muted">Draft, ready, live, or completed.</p>
          </article>
        </section>
      </main>
    </AppShell>
  );
}
