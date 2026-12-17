# Cricket Core Engine Specification

## Location
`packages/cricket-core`

## Purpose
The cricket core engine is the brain of the app. It receives match state, ball events, and rules, then returns the next valid state, scorecard, result, and player stats.

## Engine Must Be Pure
The engine must not:
- read/write database,
- call APIs,
- open sockets,
- access browser APIs,
- handle auth,
- mutate external state.

## Public API
```ts
applyBallEvent(input: ApplyBallEventInput): ApplyBallEventResult
recalculateFromEvents(input: RecalculateInput): RecalculateResult
generateScorecard(input: ScorecardInput): Scorecard
calculatePlayerMatchStats(input: PlayerMatchStatsInput): PlayerMatchStats[]
calculateResult(input: ResultInput): MatchResult
validateBallEvent(input: ValidateBallEventInput): ValidationResult
```

## Suggested Internal Structure
```txt
packages/cricket-core/src/
├── index.ts
├── engine.ts
├── types.ts
├── rules/
│   ├── standard.rules.ts
│   ├── tennis-ball.rules.ts
│   ├── box-cricket.rules.ts
│   └── custom.rules.ts
├── calculators/
│   ├── team-score.calculator.ts
│   ├── batter-score.calculator.ts
│   ├── bowler-figures.calculator.ts
│   ├── extras.calculator.ts
│   ├── over.calculator.ts
│   ├── strike-rotation.calculator.ts
│   ├── partnership.calculator.ts
│   ├── scorecard.calculator.ts
│   ├── player-stats.calculator.ts
│   └── result.calculator.ts
├── validators/
│   ├── ball-event.validator.ts
│   ├── wicket.validator.ts
│   └── innings.validator.ts
└── tests/
```

## Input Example
```ts
applyBallEvent({
  currentState,
  event: {
    type: "BALL",
    strikerId: "p1",
    nonStrikerId: "p2",
    bowlerId: "p9",
    runsBatter: 4,
    extrasType: null,
    extrasRuns: 0,
    wicket: null,
  },
  rules: standardRules,
});
```

## Output Example
```ts
{
  nextState: {
    score: 46,
    wickets: 2,
    legalBalls: 33,
    oversText: "5.3",
    strikerId: "p1",
    nonStrikerId: "p2",
    bowlerId: "p9"
  },
  displayEvent: "4",
  derivedStatsPatch: {...},
  validationErrors: []
}
```

## Required Tests
- 0, 1, 2, 3, 4, 6 runs.
- Odd run changes striker.
- End of over changes striker.
- Wide adds extra but no legal ball.
- No ball adds extra but no legal ball.
- Bye/leg bye handling.
- Bowled/caught/LBW/stumped/run out.
- Run out with striker or non-striker out.
- Undo/recalculate.
- Target and result.
