import { AppShell } from "../../../../components/AppShell";
import { ScoringConsole } from "../../../../components/scoring/ScoringConsole";

export default async function ScorePage({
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
            <p className="eyebrow">Scoring console</p>
            <h1>{matchId}</h1>
          </div>
        </div>
        <ScoringConsole matchId={matchId} />
      </main>
    </AppShell>
  );
}
