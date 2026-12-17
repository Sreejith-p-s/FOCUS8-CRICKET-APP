# Scoring Rules

## Legal Ball Rules
A delivery is legal unless it is wide or no-ball.

| Event | Counts as legal ball? |
|---|---|
| Normal run | Yes |
| Dot ball | Yes |
| Wicket on legal delivery | Yes |
| Bye | Yes |
| Leg bye | Yes |
| Wide | No |
| No ball | No |

## Runs
Team score = batter runs + extras.

## Extras
| Extra | Team Runs | Batter Runs | Bowler Runs | Legal Ball |
|---|---:|---:|---:|---|
| Wide | At least 1 | 0 | Yes | No |
| No ball | At least 1 | Batter runs if hit | Yes | No |
| Bye | Runs taken | 0 | No | Yes |
| Leg bye | Runs taken | 0 | No | Yes |

## Strike Rotation
- Odd runs usually rotate strike.
- End of over rotates strike.
- If both odd run and end over happen, rotation effect combines.
- Wicket and run-out rules may override next striker.

## Wickets
Supported MVP wicket types:
- Bowled
- Caught
- LBW
- Stumped
- Run out
- Hit wicket
- Retired out
- Retired hurt

## Bowler Wicket Credit
| Wicket Type | Bowler Gets Wicket? |
|---|---|
| Bowled | Yes |
| Caught | Yes |
| LBW | Yes |
| Stumped | Yes |
| Hit wicket | Yes |
| Run out | No |
| Retired out | No |
| Retired hurt | No |

## End of Innings
Innings ends when:
- overs completed,
- wickets completed,
- target reached in chase,
- scorer manually ends innings,
- team declares/forfeits if rule enabled.

## Result Calculation
- Batting first team wins by runs if chasing team score is lower after innings.
- Chasing team wins by wickets if target is reached.
- Scores equal after both innings = tie, unless super over enabled.

## Local Rules Extension
Create rule profiles for:
- Standard cricket
- Tennis ball cricket
- Box cricket
- Custom local rules

Rule profile should define:
```ts
{
  ballsPerOver: 6,
  maxOvers: 10,
  playersPerSide: 8,
  lastManBatting: false,
  allowRetiredOut: true,
  wideCountsAsLegalBall: false,
  noBallCountsAsLegalBall: false,
  superOverEnabled: false
}
```
