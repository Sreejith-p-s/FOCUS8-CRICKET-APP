# Observability and Backup

## Logging
Include:
- request ID,
- user ID if authenticated,
- match ID for scoring requests,
- action name,
- latency,
- error code.

## Metrics
Track:
- score-ball request count,
- score-ball error count,
- live socket connections,
- active match rooms,
- public live score views,
- DB query latency,
- Redis connection status.

## Error Handling
Use structured errors:
```json
{
  "code": "MATCH_NOT_LIVE",
  "message": "Cannot score because match is not live"
}
```

## Backup
Files:
```txt
infra/scripts/backup-db.sh
infra/scripts/restore-db.sh
infra/scripts/health-check.sh
```

## Recovery Principle
If `MatchState` is corrupted, rebuild it from `BallEvent` records.
