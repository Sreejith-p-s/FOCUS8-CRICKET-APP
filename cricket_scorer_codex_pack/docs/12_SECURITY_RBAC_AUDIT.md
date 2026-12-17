# Security, RBAC, and Audit

## Roles
| Role | Access |
|---|---|
| SUPER_ADMIN | Full system access |
| ORGANIZER | Create/manage own teams, matches, tournaments |
| SCORER | Score assigned matches |
| TEAM_CAPTAIN | Manage assigned team players |
| PLAYER | View own profile/stats |
| PUBLIC | View live score only |

## Route Protection
- All mutation routes require auth.
- Score mutation requires `SCORER`, `ORGANIZER`, or `SUPER_ADMIN` plus match access.
- Public live routes are read-only and explicitly public.

## Required Guards
```txt
jwt-auth.guard.ts
roles.guard.ts
match-access.guard.ts
public-route.decorator.ts
```

## Token Rules
- Short-lived access token.
- Refresh token rotation.
- Store hashed refresh tokens only.
- Revoke refresh token on logout.

## Audit Events
Audit these actions:
- user login failure/success optional,
- create/update team,
- create/update player,
- create match,
- update toss,
- start innings,
- score ball,
- undo ball,
- correct ball,
- end innings,
- complete match,
- update player stats.

## Audit Fields
```json
{
  "actorUserId": "user_123",
  "action": "SCORE_BALL",
  "entityType": "BallEvent",
  "entityId": "ball_123",
  "matchId": "match_123",
  "before": {},
  "after": {},
  "ipAddress": "",
  "userAgent": ""
}
```

## Security Controls
- Rate limit auth endpoints.
- Rate limit public live score reads.
- Rate limit scoring mutations.
- Validate all request DTOs.
- Use secure headers.
- Use strict CORS.
- Sanitize user-provided names for display.
- Do not expose internal IDs unnecessarily in public URLs; use match code.
