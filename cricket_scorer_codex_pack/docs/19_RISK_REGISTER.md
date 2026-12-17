# Risk Register

| Risk | Impact | Mitigation |
|---|---|---|
| Scoring rules become messy | Wrong scores, hard maintenance | Keep all rules in `packages/cricket-core` and test heavily |
| Public users update score | Serious integrity issue | RBAC, public read-only routes, match access guard |
| Score dispute | Loss of trust | Immutable BallEvent history and audit logs |
| Realtime emits failed score | Viewers see wrong score | Emit only after transaction commit |
| Internet is weak at turf | Scorer frustration | Future offline queue design |
| Duplicate players | Bad career stats | Duplicate prevention and merge flow |
| Codex mixes logic into UI | Technical debt | AGENTS.md rule + acceptance checklist |
| MatchState corruption | Wrong live score | Rebuild from BallEvent records |
| High public viewer load | App slow | MatchState snapshots, Redis, scalable sockets, caching |
| Unauthorized correction | Trust issue | Audit logs, RBAC, permission checks |
