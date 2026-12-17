import { AppShell } from "../../components/AppShell";
import { LoginForm } from "./LoginForm";

export default function LoginPage() {
  return (
    <AppShell>
      <main className="page">
        <div className="hero-board">
          <section>
            <p className="eyebrow">Secure scorer access</p>
            <h1>Cricket Scorer</h1>
            <p className="muted">
              Sign in to create matches and score live play.
            </p>
            <LoginForm />
          </section>
          <div className="field-visual" aria-hidden>
            <div className="pitch" />
          </div>
        </div>
      </main>
    </AppShell>
  );
}
