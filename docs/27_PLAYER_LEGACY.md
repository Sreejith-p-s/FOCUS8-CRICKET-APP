# Player Legacy — one career across match rooms

**Implementation brief** · Extends [Player Legacy Stats](13_PLAYER_LEGACY_STATS.md) and follows [AGENTS.md](../AGENTS.md) and [rules.md](../rules.md).

Give each player one lasting cricket record across teams, tournaments and match rooms. A player can start without an account, claim their profile later and open any permitted scorecard behind their totals.

**First milestone:** Replace the zero-filled player page with a working profile. Prove that a match appears once, a correction updates the same entry, and changing teams or claiming the profile preserves history. Ship this before adding badges or public rankings.

## 1. Example to build and test

Amit plays for Focus XI without an account. The match admin adds him to the playing XI using an unclaimed player record. The scorer records 36 runs from 24 balls, out. Amit later plays for United XI using the same player ID and scores 22 not out from 15 balls.

| Action                                                                | Expected profile                                                                                           |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| First match completes                                                 | 1 match, 36 runs and a link to the scorecard                                                               |
| Second match is live                                                  | Career stays at 36 runs. Show the live innings separately.                                                 |
| Second match completes                                                | 2 matches, 58 runs, 39 balls, 1 not out, average 58.00 and strike rate 148.72                              |
| Scorer retries completion                                             | Same two entries and totals                                                                                |
| Amit verifies and claims the profile                                  | His account opens the existing record with both teams and results                                          |
| An approved correction changes 22* to 20* on the same number of balls | 2 matches, 56 runs, average 56.00 and strike rate 143.59. Retain the previous revision in the audit trail. |

The example assumes two eligible community matches. Neither qualifies for verified rankings.

## 2. Existing code and gaps

| Area                                                                      | Already available                                                                                           | Work required                                                                                                                                                 |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Database](../prisma/schema.prisma)                                       | `Player`, `PlayerClaim`, `MatchPlayer`, `PlayerMatchStats` and `PlayerCareerStats`                          | Reuse existing IDs and uniqueness constraints. Add a shareable player code and visibility controls.                                                           |
| [Match completion](../apps/api/src/modules/matches/matches.service.ts)    | Completion and finalization invoke the stats service.                                                       | Make retries and recovery reliable if the process stops after match completion.                                                                               |
| [Statistics](../apps/api/src/modules/stats/stats.service.ts)              | Match calculations call `calculatePlayerMatchStats`. Per-match rows are upserted and career totals rebuilt. | Move `aggregateCareer` out of the API into [cricket-core](../packages/cricket-core/src/index.ts). Cover the existing behavior with tests before replacing it. |
| [Player endpoints](../apps/api/src/modules/players/players.controller.ts) | Search, profile, statistics, matches and claim routes                                                       | Return permission-filtered history and exclude stale results. Avoid exposing raw database objects.                                                            |
| [Player page](../apps/web/src/app/players/%5BplayerId%5D/page.tsx)        | Profile route and summary tiles                                                                             | Replace the ID heading and hardcoded zeros with real data, history and clear loading, empty and error states.                                                 |

The sections below describe the proposed implementation. Fields, policies and routes marked as proposals require implementation and tests.

## 3. Player identity and match-room workflow

1. Keep `Player.id` as the permanent internal key. Add a unique, stable `publicCode` such as `CRIC-7K4X9P`. Generate it on the server, retry collisions and never recycle a code.
2. In the match room, let an authorized organizer select a player by code, scan a profile QR or search permitted records. Show enough context to distinguish similar names without revealing private phone numbers.
3. If no match exists, offer **Create unclaimed player**. Show the new code so the player can reuse it at the next match. Never merge records automatically by name or phone.
4. Save the selected player and team in `MatchPlayer`. A player can represent different teams across matches. Reject duplicate selection within a match. Preserve the historical team even if the current roster changes.
5. The creator can score or delegate scoring under the room's permissions. Credit the player IDs on each delivery. Changing the active scorer must leave player attribution unchanged.
6. An authorized team or match manager can issue a private, expiring, single-use claim invitation. Store only its token hash. Require an authenticated account and verified contact match or an approved identity review. Redeem atomically and audit the action.
7. Link the account to the original player. Reject a second claimant or an account already linked to another player. A profile code, public QR or room code grants no ownership or scoring privileges.

**Duplicate resolution:** Require administrator review and evidence. Keep a reversible mapping from duplicate IDs to the surviving identity. Block automatic resolution when both IDs appear in one match. Preserve all original ball events, rebuild affected records and audit the decision.

## 4. What counts toward a career

Use these proposed defaults consistently in profiles, badges, filters and leaderboards.

| Match category       | Personal history        | Career totals | Official rankings                               |
| -------------------- | ----------------------- | ------------- | ----------------------------------------------- |
| Practice             | Yes, labeled separately | No            | No                                              |
| Community            | Yes                     | Yes           | No                                              |
| Verified competitive | Yes                     | Yes           | Only after `FINAL` and independent verification |

- Count career contributions only from `COMPLETED` or `FINAL` matches with current, non-stale results. Transitioning from completed to final must never add a second match.
- Show live, paused and provisional performances separately. Exclude abandoned matches from career totals. Mark a result under review until its revised totals are ready.
- Count selected playing XI members once per eligible match. Distinguish **did not bat**, **0 out** and **0 not out**. Preserve participation explicitly when the existing summary fields cannot distinguish these outcomes.
- Only an authorized competition reviewer independent of the match creator and scorer can verify a result. Bind verification to the published revision. A correction requires fresh verification before the result returns to official rankings.
- Keep visibility independent of match category. For public profiles and rankings, use only permitted public contributions. Exclude private and unlisted matches from public totals, history, charts, badges and search results.

## 5. Calculation, correction and recovery

**Engine.** Put all cricket calculations in `packages/cricket-core`. Export pure, named functions for match statistics, career aggregation, recent form and achievements. Supply ordered events, participation, match rules and eligible records as inputs. Keep database access, authentication and network calls in the API.

**Write path**

1. Commit the result, revision, audit entry and durable stats work item in the match transaction. Publish live notifications only after commit. Use the existing outbox or an equivalent retryable mechanism.
2. Read the playing XI, rules and effective delivery history. Reuse the scoring replay order, including corrections and voids. Derive statistics from immutable events.
3. In a transaction, verify that the result revision is still current. Upsert one `PlayerMatchStats` row per `(matchId, playerId)`. Mark superseded contributions stale and include both previous and current participants in the rebuild.
4. Recompute each affected career from eligible match records. Serialize concurrent rebuilds for the same player in a consistent lock order. Upsert the career projection and record the processed revision. A retry must produce identical totals.
5. Audit completion and invalidate affected profile and ranking caches after commit. If a job fails, retain it for retry and show **Updating stats**. Never present stale data as a confirmed result.

**Disputes and corrections.** Players can flag a scorecard with a reason. Only authorized match officials may apply a correction through the existing audited scoring flow. Preserve the original event and correction reference. Rebuild totals, recent form, records, badges and rankings. Prevent an older job from overwriting a newer revision. Never offer direct editing of career totals.

## 6. Profile and match history

| View          | What the player sees                                                                                                |
| ------------- | ------------------------------------------------------------------------------------------------------------------- |
| Overview      | Display name, optional photo, player code, role, batting and bowling styles, matches, runs, wickets and recent form |
| Batting       | Innings, runs, balls, highest score, not outs, average, strike rate, fours, sixes, fifties and hundreds             |
| Bowling       | Innings, balls, overs, runs conceded, wickets, best figures, average, economy and strike rate                       |
| Fielding      | Catches, run-outs and stumpings                                                                                     |
| Match history | Date played, team, opponent, format, batting, bowling, result, verification label and scorecard link                |
| Progress      | Last five innings, career graph and milestones linked to supporting matches                                         |

Show undefined rates as **—** and genuine zero values as **0**. Make recent form and history follow match chronology, regardless of when a correction or rebuild ran. Use the engine's configured balls per over. Keep incompatible format rates separate unless the engine defines a combined measure.

Offer filters by team, competition, season, year, match category, ball type and overs. Apply the same filter set to totals and history before pagination. Show unavailable historical metadata as **Unknown**. Include accessible table alternatives to graphs and keyboard access to filters and scorecards.

### API and privacy

Reuse these existing routes under `/api/v1`. Extend response contracts through explicit DTOs and preserve existing consumers.

| Route                                                                     | Responsibility                                                                             |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `GET /players/:playerId`                                                  | Permitted profile fields and player code                                                   |
| `GET /players/:playerId/stats`                                            | Filtered career summary, result freshness and recent form                                  |
| `GET /players/:playerId/matches`                                          | Cursor-paginated history with a stable match ID tie-breaker and authorized scorecard links |
| `GET /players/me` and `PATCH /players/me`                                 | Claim owner's profile and editable personal details only                                   |
| `POST /players/:playerId/claim-invite`                                    | Scoped invitation creation                                                                 |
| `POST /players/claims/:claimId/approve` and `POST /players/claims/redeem` | Reviewed approval and single-use redemption                                                |

Apply the same visibility and freshness checks to alternate reads such as `GET /stats/players/:playerId`. Validate filters, cap page sizes, enforce RBAC and resource access, and rate-limit search, claims and public reads.

**Proposed public sharing:** Default new profiles to private. Let a verified owner opt in to a read-only `/p/:publicCode` page and matching QR. Expose only explicitly allowed fields through a dedicated public DTO and explicitly public route. Exclude phone numbers, email, account IDs, claim tokens and private match details. Revoking sharing must invalidate cached public responses. Keep claim links separate from share links.

## 7. Milestones and delivery plan

Proposed personal badges include the first completed eligible match, first century, five wickets in an innings, 50 catches, 100 sixes, 1,000 runs, 100 matches and 5,000 runs. Version thresholds and link each award to the qualifying performance. Recompute after corrections so a retry cannot duplicate an award and an invalidated performance cannot retain one.

| Phase                | Tasks                                                                       | Exit condition                                                                                           |
| -------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 1. Real profiles     | PL01 profile data, PL03 history, PL06 correction recovery, PL07 stat tables | The example in section 1 passes across the engine, API and UI.                                           |
| 2. Identity          | PL02 shareable ID, PL04 claims, PL05 duplicate review                       | A guest claims prior matches without losing or duplicating records.                                      |
| 3. Trust and sharing | PL09 verification, PL11 privacy controls, public profile and QR             | Unauthorized viewers cannot infer restricted matches. Official rankings include only eligible revisions. |
| 4. Progress          | PL08 trends and filters, PL10 achievements                                  | Filtered totals and awards reconcile with the linked scorecards.                                         |
| Every phase          | PL12 automated tests, migrations and documentation                          | Relevant tests run and pass. Report any unverified paths.                                                |

### Migration and recovery

Add fields in compatible stages. Backfill player codes in batches before enforcing uniqueness and required values. Preserve all existing IDs and claims. Review historical match classifications before publishing rankings. Rebuild into a comparison dataset and investigate differences before switching reads. Keep a rollback path to the prior read model. Never delete or rewrite event history to repair a derived total.

## 8. Acceptance checklist

- [ ] **Engine** — Test the worked example, zero-ball dismissals, did-not-bat cases, no dismissals, wicketless spells, fielding, local over lengths, best-figure ties and milestone boundaries.
- [ ] **PostgreSQL** — Retry completion, race two matches involving one player, interrupt a rebuild and replay out-of-order revisions. Compare stored totals with a full rebuild.
- [ ] **Identity** — Test expired, reused, wrong-contact and concurrent claims. Confirm identical names remain separate and a new team preserves past entries.
- [ ] **HTTP and privacy** — Verify access for owners, scorers, unrelated users and anonymous viewers. Inspect response fields and confirm restricted matches cannot leak through counts or aggregates.
- [ ] **Browser** — Create a room, select a guest player, hand over scoring, complete a match, claim the profile and open its scorecard. Correct the result and check the updated profile in another session.
- [ ] **Release** — Run the checks in [rules.md](../rules.md) and the [QA checklist](23_SENIOR_QA_DEV_AGENT.md). Record actual test counts. Run browser and real PostgreSQL tests separately from mocked API tests.
