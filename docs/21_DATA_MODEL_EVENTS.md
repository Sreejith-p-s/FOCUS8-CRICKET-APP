# Data Model Events

## Why Events
Every delivery is a business event. Storing events allows the app to recalculate score, audit disputes, and support corrections safely.

## Event Types
### BallEvent
A scoring delivery.

### CorrectionEvent
A historical correction or voiding of a previous event.

### InningsEvent
Start/end innings.

### MatchEvent
Start/complete/abandon match.

## BallEvent Fields
```ts
type BallEvent = {
  id: string;
  matchId: string;
  inningsId: string;
  sequenceNumber: number;
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  runsBatter: number;
  extrasType: "WIDE" | "NO_BALL" | "BYE" | "LEG_BYE" | null;
  extrasRuns: number;
  isLegalBall: boolean;
  wicket: null | {
    type: "BOWLED" | "CAUGHT" | "LBW" | "STUMPED" | "RUN_OUT" | "HIT_WICKET" | "RETIRED_OUT" | "RETIRED_HURT";
    outPlayerId: string;
    fielderId?: string;
  };
  createdById: string;
  createdAt: string;
};
```

## Event Ordering
Use `sequenceNumber` per innings. Do not rely only on timestamp.

## Undo Strategy
Preferred MVP:
- Mark last event as voided.
- Add audit log.
- Recalculate match state from non-voided events.

Avoid permanently deleting ball events.

## Rebuild Strategy
```txt
Fetch all non-voided events ordered by sequenceNumber
  -> cricket-core.recalculateFromEvents
  -> update MatchState
  -> regenerate scorecard/stats
```
