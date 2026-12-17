import { AppShell } from "../../../components/AppShell";
import { MatchCreateForm } from "./MatchCreateForm";

export default function CreateMatchPage() {
  return (
    <AppShell>
      <main className="page stack">
        <div className="page-header">
          <div>
            <p className="eyebrow">Setup</p>
            <h1>Create match</h1>
          </div>
        </div>
        <MatchCreateForm />
      </main>
    </AppShell>
  );
}
