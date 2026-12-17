# System Architecture

## High-Level Architecture
```txt
Next.js PWA
  - Scorer UI
  - Public live score page
  - Player profile
        |
        v
NestJS API
  - Auth/RBAC
  - Match management
  - Scoring orchestration
  - Live score API
        |
        v
packages/cricket-core
  - Pure scoring engine
  - Rules and calculations
        |
        v
PostgreSQL + Redis
  - Ball events
  - Match state snapshots
  - Player stats
  - Socket scaling
```

## Design Pattern
Use an event-driven scoring model:
- `BallEvent` is the immutable source of truth.
- `MatchState` is a derived live snapshot.
- `Scorecard` is generated from events.
- `PlayerCareerStats` are derived from completed matches.

## Why This Architecture
- Easy to recalculate disputed scores.
- Easy to audit corrections.
- Works for realtime live score.
- Can support different local rules.
- Can scale public viewers independently.
- Core engine can be reused by web, mobile, backend, and future apps.

## Core Principle
The authoritative score is never calculated in the frontend. The frontend only displays server-approved match state.
