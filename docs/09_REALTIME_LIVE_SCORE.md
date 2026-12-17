# Realtime Live Score Architecture

## Goal
Teams and viewers should see score updates immediately after scorer records a ball.

## Technology
Use Socket.IO with Redis adapter for horizontal scaling.

## Rooms
Each match has one public room:
```txt
match:{matchCode}
```

Example:
```txt
match:F8-PAN-2026-001
```

## Events Emitted by Server
```txt
match:score-updated
match:wicket
match:innings-ended
match:completed
match:correction-made
match:error
```

## Client Subscription Flow
```txt
Public page opens /live/:matchCode
  -> Fetch initial score snapshot by HTTP
  -> Connect to Socket.IO
  -> Join room match:{matchCode}
  -> Receive score updates
```

## Scoring Flow with Realtime
```txt
Score request
  -> DB transaction begins
  -> Save BallEvent
  -> Recalculate MatchState
  -> Save AuditLog
  -> Commit transaction
  -> Emit match:score-updated
```

## Important Rules
- Do not emit realtime update before DB transaction commits.
- Public sockets can subscribe only; they cannot score.
- Score mutation must go through authenticated HTTP API or authenticated scorer socket if implemented later.
- Use Redis adapter when running multiple API instances.

## Payload Example
```json
{
  "matchCode": "F8-PAN-2026-001",
  "score": 72,
  "wickets": 4,
  "oversText": "7.3",
  "battingTeam": "Focus 8",
  "target": 96,
  "requiredRuns": 24,
  "ballsRemaining": 15,
  "striker": { "id": "p1", "name": "Rahul", "runs": 18, "balls": 10 },
  "nonStriker": { "id": "p2", "name": "Ajay", "runs": 7, "balls": 6 },
  "bowler": { "id": "p9", "name": "Kiran", "overs": "1.3", "runs": 12, "wickets": 1 },
  "lastOver": ["1", "4", "W", "0", "2", "1"]
}
```
# Concurrent scoring

Ball submissions lock the match row inside the database transaction before
reading the live snapshot and calculating the next score. Concurrent ball
submissions therefore use the latest committed snapshot. This lock does not yet
cover undo, corrections, or innings transitions; those operations must not be
performed concurrently with scoring until they share the same locking protocol.

