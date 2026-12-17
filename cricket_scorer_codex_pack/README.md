# Cricket Scorer Codex Pack

This repository specification is for building a secure, scalable cricket scoring platform.

## Product Summary
The app lets an umpire/scorer:
- create a match,
- select teams and players,
- score every ball easily,
- share a public live score link,
- generate scorecards automatically,
- update player legacy/career stats after match completion.

## Core Design
The scorer is built as a pure core engine in `packages/cricket-core`. The app stores every ball as an event. Live score, scorecard, and player legacy are derived from those events.

## How to Use with Codex
1. Place all files from this pack into the repo root.
2. Ask Codex: `Read AGENTS.md, PLANS.md, and docs/00_MASTER_INDEX.md first.`
3. Ask Codex to build phase-by-phase, starting with repo setup and `packages/cricket-core`.
4. Do not ask Codex to build the whole app in one single task.

## Recommended First Codex Prompt
```txt
Read AGENTS.md, PLANS.md, and all files in docs. Build Phase 0 and Phase 1 only: monorepo setup and packages/cricket-core with tests. Do not build the UI yet. Ensure cricket-core has no database, network, UI, or auth dependencies.
```
