# Non-Functional Requirements

## Performance
- Score-ball API should respond under 300 ms in normal conditions.
- Public live score initial load under 1 second for normal match data.
- Realtime score update should reach viewers within 1-2 seconds.

## Scalability
- BallEvent storage supports many matches.
- Redis Socket.IO adapter supports multiple API instances.
- Public live score pages are read-heavy and should be cache-friendly where possible.
- MatchState avoids recalculating full score for every viewer request.

## Reliability
- Score mutations must be transactional.
- Realtime emits only after DB commit.
- MatchState must be rebuildable.
- Audit logs must preserve correction history.

## Security
- RBAC enforced.
- Public live routes are read-only.
- Refresh token rotation.
- Rate limits.
- Input validation.

## Maintainability
- Clear package boundaries.
- Core engine is pure and heavily tested.
- Detailed docs kept updated.
- Simple module structure.

## Usability
- Scorer can record common balls in one or two taps.
- Public viewer should not need login.
- Share link works easily on WhatsApp.
