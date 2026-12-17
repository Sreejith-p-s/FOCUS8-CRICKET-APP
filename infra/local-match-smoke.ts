// Explicit local development smoke test; creates one synthetic match.
const base = process.env.SMOKE_API_URL ?? "http://localhost:4000/api/v1";
let token = "";
async function api<T>(path: string, body?: unknown): Promise<T> {
  if (path.endsWith("/score-ball") && body && typeof body === "object")
    body = { ...body, commandId: crypto.randomUUID() };
  const response = await fetch(base + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok)
    throw new Error(`${path}: ${response.status} ${await response.text()}`);
  const result = await response.json() as T;
  if (path.endsWith("/score-ball")) {
    const retry = await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    if (!retry.ok) throw new Error(`Retry rejected: ${retry.status}`);
    const duplicate = await retry.json() as { event: { id: string } };
    if (duplicate.event.id !== (result as { event: { id: string } }).event.id) throw new Error("Retry created another delivery");
  }
  return result;
}
type Team = { id: string; players: { playerId: string }[] };
type Match = {
  id: string;
  matchCode: string;
  status: string;
  matchState: {
    inningsId: string;
    strikerId: string;
    nonStrikerId: string;
    score: number;
    target: number;
  };
};
const auth = await api<{
  user: { id: string };
  tokens: { accessToken: string };
}>("/auth/login", {
  email: "admin@cricketscorer.local",
  password: "Admin123!",
});
token = auth.tokens.accessToken;
const teams = await api<Team[]>("/teams");
const a = teams[0];
const b = teams[1];
if (!a || !b || a.players.length < 2 || b.players.length < 2)
  throw new Error("Seed two teams with players first");
let match = await api<Match>("/matches", {
  teamAId: a.id,
  teamBId: b.id,
  overs: 1,
  matchType: "LOCAL_SMOKE",
  rulesProfile: { playersPerSide: 4 },
});
const path = `/matches/${match.id}`;
await api(path + "/playing-xi", {
  players: [a, b].flatMap((t) =>
    t.players.map((p) => ({ teamId: t.id, playerId: p.playerId })),
  ),
});
await api(path + "/assign-scorer", { scorerId: auth.user.id });
await api(path + "/toss", { tossWinnerId: a.id, tossDecision: "BAT" });
match = await api<Match>(path + "/start", {});
for (let i = 0; i < 6; i++)
  await api(path + "/score-ball", {
    inningsId: match.matchState.inningsId,
    strikerId: a.players[0]!.playerId,
    nonStrikerId: a.players[1]!.playerId,
    bowlerId: b.players[0]!.playerId,
    runsBatter: 0,
    extrasRuns: 0,
  });
match = await api<Match>(path + "/start-chase", {});
if (match.matchState.target !== 1) throw new Error("Wrong chase target");
await api(path + "/score-ball", {
  inningsId: match.matchState.inningsId,
  strikerId: b.players[0]!.playerId,
  nonStrikerId: b.players[1]!.playerId,
  bowlerId: a.players[0]!.playerId,
  runsBatter: 1,
  extrasRuns: 0,
});
match = await api<Match>(path + "/complete", {});
if (match.status !== "COMPLETED") throw new Error("Match not finalized");
console.log(
  JSON.stringify({
    matchId: match.id,
    status: match.status,
    live: `/live/${match.matchCode}`,
  }),
);
