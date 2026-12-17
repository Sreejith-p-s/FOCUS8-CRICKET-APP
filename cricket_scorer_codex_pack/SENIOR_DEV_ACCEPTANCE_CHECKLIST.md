# Senior Developer Acceptance Checklist

Use this before accepting any Codex-generated implementation.

## Architecture
- [ ] `packages/cricket-core` exists and is the only place with scoring logic.
- [ ] API controllers are thin and call services.
- [ ] Database code does not contain cricket rule logic.
- [ ] Frontend components do not calculate authoritative score.
- [ ] Ball events are the source of truth.
- [ ] Match state is derived and rebuildable.

## Core Engine
- [ ] Pure TypeScript functions.
- [ ] No DB imports.
- [ ] No HTTP imports.
- [ ] No WebSocket imports.
- [ ] No frontend imports.
- [ ] Covers runs, extras, wickets, legal balls, striker rotation, overs, innings, result, scorecard, player stats.
- [ ] Has tests for wide, no ball, bye, leg bye, run out, caught, bowled, LBW, stumped, retired, undo, over end, result.

## Security
- [ ] Public live score is read-only.
- [ ] Score updates require authenticated scorer/admin.
- [ ] Match access guard checks scorer is assigned to match or organizer owns match.
- [ ] Refresh tokens are hashed.
- [ ] Sensitive env values are not committed.
- [ ] Rate limiting exists.
- [ ] Request bodies are validated.
- [ ] Audit logs capture score changes and admin actions.

## Database
- [ ] `BallEvent` is append-only or history preserving.
- [ ] `CorrectionEvent`/audit log exists for edits.
- [ ] Indexes exist for `matchId`, `matchCode`, `inningsId`, `sequenceNumber`, and player stat queries.
- [ ] Prisma migrations are checked in.
- [ ] Seed data works.

## Realtime
- [ ] Socket rooms are per match.
- [ ] Realtime emit happens only after transaction success.
- [ ] Viewers cannot emit score mutation events.
- [ ] Redis adapter is planned/implemented for horizontal scale.

## Frontend
- [ ] Scoring screen is mobile-first.
- [ ] Common scoring actions are one or two taps.
- [ ] Undo is obvious but protected.
- [ ] Public page works without login.
- [ ] Share button copies live score link.
- [ ] Player profile shows legacy stats.

## Testing
- [ ] Core unit tests pass.
- [ ] API integration tests pass.
- [ ] E2E test covers create match -> score -> live update -> complete match -> player stats.
- [ ] Load test exists for public live viewers.

## Production
- [ ] Docker files exist.
- [ ] Health endpoint exists.
- [ ] Database backup script exists.
- [ ] Logs include request ID/correlation ID.
- [ ] CI runs lint, test, and build.
