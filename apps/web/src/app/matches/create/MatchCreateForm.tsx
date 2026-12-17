"use client";

import { CalendarPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

import { apiFetch, authOptions } from "../../../lib/api";

type MatchResponse = {
  id: string;
  matchCode: string;
};

type TeamOption = {
  id: string;
  name: string;
  shortName?: string | null;
};

export function MatchCreateForm() {
  const router = useRouter();
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [teamAId, setTeamAId] = useState("");
  const [teamBId, setTeamBId] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [matchCategory, setMatchCategory] = useState<
    "FRIENDLY" | "TOURNAMENT" | "PRACTICE"
  >("FRIENDLY");
  const [overs, setOvers] = useState(7);
  const [matchType, setMatchType] = useState("FPL-7");
  const [playersPerSide, setPlayersPerSide] = useState(9);
  const [maxOversPerBowler, setMaxOversPerBowler] = useState(2);
  const [ballType, setBallType] = useState<"LEATHER" | "TENNIS" | "OTHER">(
    "TENNIS",
  );
  const [scheduledAt, setScheduledAt] = useState("");
  const [visibility, setVisibility] = useState<
    "PUBLIC" | "UNLISTED" | "PRIVATE"
  >("PUBLIC");

  useEffect(() => {
    let cancelled = false;
    void apiFetch<TeamOption[]>("/teams", authOptions())
      .then((list) => {
        if (cancelled) return;
        setTeams(list);
        if (list[0]) setTeamAId(list[0].id);
        if (list[1]) setTeamBId(list[1].id);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = (err as { message?: string })?.message;
        setMessage(
          msg
            ? `Could not load teams (${msg}). Make sure you are signed in.`
            : "Could not load teams. Sign in first.",
        );
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function applyFormatPreset(format: string) {
    setMatchType(format);
    if (format === "FPL-7") {
      setOvers(7);
      setPlayersPerSide(9);
      setMaxOversPerBowler(2);
    } else if (format === "T5") {
      setOvers(5);
      setPlayersPerSide(8);
      setMaxOversPerBowler(1);
    } else if (format === "T10") {
      setOvers(10);
      setPlayersPerSide(11);
      setMaxOversPerBowler(2);
    } else if (format === "T20") {
      setOvers(20);
      setPlayersPerSide(11);
      setMaxOversPerBowler(4);
    }
  }

  function applyFplPreset() {
    setMatchCategory("TOURNAMENT");
    applyFormatPreset("FPL-7");
    setBallType("TENNIS");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    if (teamAId && teamBId && teamAId === teamBId) {
      setMessage("Team A and Team B must be different.");
      return;
    }
    setLoading(true);
    const form = new FormData(event.currentTarget);

    try {
      const match = await apiFetch<MatchResponse>("/matches", {
        method: "POST",
        ...authOptions(),
        body: JSON.stringify({
          teamAId,
          teamBId,
          venue: form.get("venue"),
          overs,
          matchType,
          visibility,
          rulesProfile: {
            ballsPerOver: 6,
            maxOvers: overs,
            playersPerSide,
            lastManBatting: false,
            allowRetiredOut: true,
            wideCountsAsLegalBall: false,
            noBallCountsAsLegalBall: false,
            superOverEnabled: false,
            freeHitEnabled: true,
            maxOversPerBowler: maxOversPerBowler > 0 ? maxOversPerBowler : null,
            matchCategory,
            ballType,
            ...(scheduledAt ? { scheduledAt } : {}),
          },
        }),
      });
      router.push(`/matches/${match.id}`);
    } catch (err: unknown) {
      const errObj = err as { message?: string | string[]; status?: number };
      const detail = Array.isArray(errObj?.message)
        ? errObj.message.join(", ")
        : errObj?.message;
      if (errObj?.status === 403) {
        setMessage(
          "Permission denied (403): sign in as Admin (admin@cricketscorer.local) or Organizer to create matches.",
        );
      } else if (errObj?.status === 401) {
        setMessage(
          "Session expired or not signed in (401). Please sign in again.",
        );
      } else {
        setMessage(
          detail ? `Create match failed: ${detail}` : "Create match failed",
        );
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="panel stack" onSubmit={(e) => void submit(e)}>
      <div className="row" style={{ gap: "0.5rem", flexWrap: "wrap" }}>
        <button className="button" type="button" onClick={applyFplPreset}>
          Apply FPL 7-Over / 9-Player Preset
        </button>
      </div>
      <div className="form-grid">
        <label className="field">
          <span>Match category</span>
          <select
            value={matchCategory}
            onChange={(e) =>
              setMatchCategory(
                e.target.value as "FRIENDLY" | "TOURNAMENT" | "PRACTICE",
              )
            }
          >
            <option value="FRIENDLY">Friendly</option>
            <option value="TOURNAMENT">Tournament</option>
            <option value="PRACTICE">Practice</option>
          </select>
        </label>
        <label className="field">
          <span>Match format</span>
          <select
            value={matchType}
            onChange={(e) => applyFormatPreset(e.target.value)}
          >
            <option value="FPL-7">FPL-7 (7 overs)</option>
            <option value="T5">T5 (5 overs)</option>
            <option value="T10">T10 (10 overs)</option>
            <option value="T20">T20 (20 overs)</option>
            <option value="CUSTOM">Custom Limited Overs</option>
          </select>
        </label>
        <label className="field">
          <span>Team A</span>
          {teams.length > 0 ? (
            <select
              name="teamAId"
              value={teamAId}
              onChange={(e) => setTeamAId(e.target.value)}
              required
            >
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.id})
                </option>
              ))}
            </select>
          ) : (
            <input
              name="teamAId"
              value={teamAId}
              onChange={(e) => setTeamAId(e.target.value)}
              placeholder="seed-team-focus"
              required
            />
          )}
        </label>
        <label className="field">
          <span>Team B</span>
          {teams.length > 0 ? (
            <select
              name="teamBId"
              value={teamBId}
              onChange={(e) => setTeamBId(e.target.value)}
              required
            >
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.id})
                </option>
              ))}
            </select>
          ) : (
            <input
              name="teamBId"
              value={teamBId}
              onChange={(e) => setTeamBId(e.target.value)}
              placeholder="seed-team-rivals"
              required
            />
          )}
        </label>
        <label className="field">
          <span>Overs per innings</span>
          <input
            min="1"
            max="50"
            name="overs"
            type="number"
            value={overs}
            onChange={(e) => setOvers(Number(e.target.value))}
          />
        </label>
        <label className="field">
          <span>Players per team</span>
          <input
            min="2"
            max="11"
            type="number"
            value={playersPerSide}
            onChange={(e) => setPlayersPerSide(Number(e.target.value))}
          />
        </label>
        <label className="field">
          <span>Max overs per bowler</span>
          <input
            min="1"
            max="10"
            type="number"
            value={maxOversPerBowler}
            onChange={(e) => setMaxOversPerBowler(Number(e.target.value))}
          />
        </label>
        <label className="field">
          <span>Ball type</span>
          <select
            value={ballType}
            onChange={(e) =>
              setBallType(e.target.value as "LEATHER" | "TENNIS" | "OTHER")
            }
          >
            <option value="TENNIS">Tennis</option>
            <option value="LEATHER">Leather</option>
            <option value="OTHER">Other</option>
          </select>
        </label>
        <label className="field">
          <span>Ground / Venue</span>
          <input name="venue" placeholder="Main Cricket Ground" required />
        </label>
        <label className="field">
          <span>Match date & time</span>
          <input
            type="datetime-local"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Visibility</span>
          <select
            value={visibility}
            onChange={(e) =>
              setVisibility(e.target.value as "PUBLIC" | "UNLISTED" | "PRIVATE")
            }
          >
            <option value="PUBLIC">Public</option>
            <option value="UNLISTED">Unlisted (link only)</option>
            <option value="PRIVATE">Private (authorized only)</option>
          </select>
        </label>
      </div>
      {message ? (
        <p className="muted" role="status">
          {message}
        </p>
      ) : null}
      <button className="button primary" disabled={loading} type="submit">
        <CalendarPlus size={18} aria-hidden />
        {loading ? "Creating..." : "Create match (DRAFT)"}
      </button>
    </form>
  );
}
