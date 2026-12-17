# Frontend PWA Architecture

Frontend app: `apps/web`

## Goals
- Mobile-first scoring console.
- Public live score page should work without login.
- PWA installable later.
- Low-tap scoring experience.

## Suggested Routes
```txt
/login
/dashboard
/teams
/teams/[teamId]
/players
/players/[playerId]
/matches/create
/matches/[matchId]
/matches/[matchId]/score
/live/[matchCode]
/leaderboard
```

## Scoring Components
```txt
components/scoring/
├── ScoringConsole.tsx
├── RunsPanel.tsx
├── ExtrasPanel.tsx
├── WicketPanel.tsx
├── CurrentBatters.tsx
├── CurrentBowler.tsx
├── LastOver.tsx
├── UndoButton.tsx
├── WicketDetailsModal.tsx
├── ChangeBowlerModal.tsx
├── ChangeBatterModal.tsx
└── EndInningsModal.tsx
```

## Public Score Components
```txt
components/scorecard/
├── LiveScoreHeader.tsx
├── BattingScorecard.tsx
├── BowlingScorecard.tsx
├── FallOfWickets.tsx
├── Partnerships.tsx
├── OverSummary.tsx
├── MatchResult.tsx
└── ShareScoreButton.tsx
```

## UX Rules
- Runs 0,1,2,3,4,6 must be visible immediately.
- Extras and wickets should open focused modals.
- Undo should be easy but confirm for high-impact changes.
- Show current striker, non-striker, bowler, score, and overs at all times.
- Do not force viewers to login.
- Share link must be copyable and WhatsApp-friendly.

## Frontend Must Not
- Calculate authoritative score.
- Allow public users to mutate match.
- Store secrets.
- Trust local score without server confirmation.
