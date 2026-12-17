# Cricket Auction 2026

Live tracker for the official no-demand 2026 auction. Auction rules live in `packages/auction-core`. The Next.js operator desk and presentation screen consume that engine; they do not reimplement purse, RTM, pot, or Rule 13 logic.

## Product
- Operator desk: `/auction`
- Presentation board: `/auction/live`
- State is stored in the browser (`localStorage`) and synced across tabs with `BroadcastChannel`, so a second window can be used as the projector view.

## Format
5 bidding teams, 45 players, 3 pots of 15, 2 rounds, 9 purchases plus 1 owner per team. Kings Club is a mother team only.

| Team | Owner | Purse |
|---|---|---|
| SNCA | Ajay Kumar S | 1,00,000 |
| FOCUS 8 | Mahesh Patil | 1,00,000 |
| Nightowls | Swapnil Nanivadekar | 1,00,000 |
| XI Shots A | Rathish V | 1,00,000 |
| XI Shots B | Abhilash KV | 1,00,000 |

## Rules encoded in the engine
- Base price 2,000; increment ladder 1,000 / 2,000 / 2,500 / 5,000
- Reserve 2,000 for every remaining squad slot
- Round 1: exactly 2 players per pot
- Final pot split 2–5
- Mother-team cap of 4 purchased players
- One RTM per team, nominated key players only, strictly below 25,000
- Rule 13 remaining-allocation feasibility before every confirmed sale
- No-bid fallback: base-price rotating-priority allocation among eligible teams

## Commands
```bash
pnpm test --filter @cricket-scorer/auction-core
pnpm --filter web dev
```
Then open `http://localhost:3000/auction`.
