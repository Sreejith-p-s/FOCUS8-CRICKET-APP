import { AppShell } from "../../../components/AppShell";
import { LiveClient } from "./LiveClient";

export default async function LivePage({
  params,
}: {
  params: Promise<{ matchCode: string }>;
}) {
  const { matchCode } = await params;
  return (
    <AppShell>
      <main className="page">
        <LiveClient matchCode={matchCode} />
      </main>
    </AppShell>
  );
}
