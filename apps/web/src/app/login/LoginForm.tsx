"use client";

import { KeyRound, LogIn } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

import { apiFetch, storeTokens } from "../../lib/api";

type AuthResponse = {
  user: { name: string; email: string; role: string };
  tokens: { accessToken: string; refreshToken: string };
};

type StartChallengeResponse = {
  challengeId: string;
  channel: "PHONE" | "EMAIL";
  maskedContact: string;
  expiresAt: string;
  devPreviewCode?: string;
};

export function LoginForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"otp" | "password">("otp");
  const [channel, setChannel] = useState<"PHONE" | "EMAIL">("PHONE");
  const [contact, setContact] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [maskedContact, setMaskedContact] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(event.currentTarget);

    try {
      const result = await apiFetch<AuthResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: form.get("email"),
          password: form.get("password"),
        }),
      });
      storeTokens(result.tokens);
      router.push("/dashboard");
    } catch {
      setError("Login failed");
    } finally {
      setLoading(false);
    }
  }

  async function startOtp(resend = false) {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<StartChallengeResponse>("/auth/start", {
        method: "POST",
        body: JSON.stringify({
          channel,
          contact,
          ...(resend && challengeId ? { challengeId } : {}),
        }),
      });
      setChallengeId(res.challengeId);
      setMaskedContact(res.maskedContact);
      setDevCode(res.devPreviewCode ?? null);
    } catch (e) {
      setError(
        (e as { message?: string }).message ?? "Could not start OTP challenge",
      );
    } finally {
      setLoading(false);
    }
  }

  async function verifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!challengeId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<AuthResponse>("/auth/verify", {
        method: "POST",
        body: JSON.stringify({
          challengeId,
          code,
          ...(name.trim() ? { name: name.trim() } : {}),
        }),
      });
      storeTokens(result.tokens);
      router.push("/dashboard");
    } catch (e) {
      setError(
        (e as { message?: string }).message ?? "OTP verification failed",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="panel stack">
      <div className="row" style={{ gap: "0.5rem" }}>
        <button
          className={`button ${mode === "otp" ? "primary" : ""}`}
          type="button"
          onClick={() => setMode("otp")}
        >
          <KeyRound size={16} aria-hidden />
          OTP Sign in
        </button>
        <button
          className={`button ${mode === "password" ? "primary" : ""}`}
          type="button"
          onClick={() => setMode("password")}
        >
          <LogIn size={16} aria-hidden />
          Password Sign in
        </button>
      </div>

      {mode === "otp" ? (
        !challengeId ? (
          <form
            key="otp-start"
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              void startOtp(false);
            }}
          >
            <label className="field">
              <span>Channel</span>
              <select
                value={channel}
                onChange={(e) =>
                  setChannel(e.target.value as "PHONE" | "EMAIL")
                }
              >
                <option value="PHONE">Phone OTP</option>
                <option value="EMAIL">Email OTP</option>
              </select>
            </label>
            <label className="field">
              <span>
                {channel === "PHONE" ? "Phone number" : "Email address"}
              </span>
              <input
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder={
                  channel === "PHONE" ? "+91 98765 43210" : "player@example.com"
                }
                required
              />
            </label>
            {error ? <p className="muted">{error}</p> : null}
            <button className="button primary" disabled={loading} type="submit">
              {loading ? "Sending code..." : "Send verification code"}
            </button>
          </form>
        ) : (
          <form
            key="otp-verify"
            className="stack"
            onSubmit={(e) => void verifyOtp(e)}
          >
            <p className="muted">Code sent to {maskedContact}</p>
            {devCode ? (
              <p className="muted">
                Local pilot preview code: <strong>{devCode}</strong>
              </p>
            ) : null}
            <label className="field">
              <span>6-digit code</span>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                maxLength={6}
                minLength={6}
                required
              />
            </label>
            <label className="field">
              <span>Display name (for new accounts)</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Optional"
              />
            </label>
            {error ? <p className="muted">{error}</p> : null}
            <div className="row" style={{ gap: "0.5rem" }}>
              <button
                className="button primary"
                disabled={loading}
                type="submit"
              >
                {loading ? "Verifying..." : "Verify & Sign in"}
              </button>
              <button
                className="button"
                disabled={loading}
                type="button"
                onClick={() => void startOtp(true)}
              >
                Resend code
              </button>
              <button
                className="button"
                type="button"
                onClick={() => {
                  setChallengeId(null);
                  setCode("");
                  setDevCode(null);
                }}
              >
                Change contact
              </button>
            </div>
          </form>
        )
      ) : (
        <form
          key="password-login"
          className="stack"
          onSubmit={(e) => void submitPassword(e)}
        >
          <label className="field">
            <span>Email</span>
            <input name="email" type="email" required />
          </label>
          <label className="field">
            <span>Password</span>
            <input name="password" type="password" minLength={8} required />
          </label>
          {error ? <p className="muted">{error}</p> : null}
          <button className="button primary" disabled={loading} type="submit">
            <LogIn size={18} aria-hidden />
            {loading ? "Signing in" : "Sign in"}
          </button>
        </form>
      )}
    </div>
  );
}
