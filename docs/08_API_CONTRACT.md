# API Contract

Base path: `/api/v1`

## Auth
```http
POST /auth/register
POST /auth/login
POST /auth/refresh
POST /auth/logout
GET  /auth/me
```

## Teams
```http
POST /teams
GET  /teams
GET  /teams/:teamId
PATCH /teams/:teamId
POST /teams/:teamId/players
DELETE /teams/:teamId/players/:playerId
```

## Players
```http
POST /players
GET  /players
GET  /players/:playerId
PATCH /players/:playerId
GET  /players/:playerId/stats
GET  /players/:playerId/matches
```

## Matches
```http
POST /matches
GET  /matches
GET  /matches/:matchId
PATCH /matches/:matchId
POST /matches/:matchId/playing-xi
POST /matches/:matchId/toss
POST /matches/:matchId/assign-scorer
POST /matches/:matchId/start
POST /matches/:matchId/complete
```

## Innings
```http
POST /matches/:matchId/innings/start
POST /matches/:matchId/innings/:inningsId/end
POST /matches/:matchId/innings/:inningsId/change-batter
POST /matches/:matchId/innings/:inningsId/change-bowler
```

## Scoring
```http
POST /matches/:matchId/score-ball
POST /matches/:matchId/undo-last-ball
POST /matches/:matchId/correct-ball
GET  /matches/:matchId/events
GET  /matches/:matchId/scorecard
```

### Score Ball Request
```json
{
  "inningsId": "inn_123",
  "strikerId": "p1",
  "nonStrikerId": "p2",
  "bowlerId": "p9",
  "runsBatter": 4,
  "extrasType": null,
  "extrasRuns": 0,
  "wicket": null
}
```

### Wicket Example
```json
{
  "inningsId": "inn_123",
  "strikerId": "p1",
  "nonStrikerId": "p2",
  "bowlerId": "p9",
  "runsBatter": 0,
  "extrasType": null,
  "extrasRuns": 0,
  "wicket": {
    "type": "CAUGHT",
    "outPlayerId": "p1",
    "fielderId": "p8"
  }
}
```

## Public Live Score
No login required.

```http
GET /live/:matchCode
GET /live/:matchCode/scorecard
GET /live/:matchCode/commentary
```

Public live APIs must never allow mutations.

## Stats
```http
GET /stats/leaderboard
GET /stats/players/:playerId
GET /stats/teams/:teamId
```

## Admin/Audit
```http
GET /audit-logs?matchId=:matchId
```

## API Error Shape
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid scoring input",
    "details": []
  }
}
```

## API Success Shape
```json
{
  "success": true,
  "data": {}
}
```
