# Player Legacy Stats

## Goal
Every completed match should update player legacy/career stats.

## Player Match Stats
Generated after match completion from ball events.

### Batting
- Runs
- Balls
- 4s
- 6s
- Strike rate
- Out/not out
- Dismissal type
- Batting position

### Bowling
- Balls
- Overs
- Runs conceded
- Wickets
- Economy
- Maidens if tracked
- Wides/no-balls conceded

### Fielding
- Catches
- Run outs
- Stumpings

## Career Stats
Career stats should be rebuildable from completed matches.

### Batting Career
- Matches
- Innings
- Runs
- Balls
- Highest score
- Average
- Strike rate
- 50s
- 100s
- 4s
- 6s
- Not outs

### Bowling Career
- Matches
- Innings
- Balls
- Overs
- Runs conceded
- Wickets
- Best bowling
- Average
- Economy
- Strike rate

### Fielding Career
- Catches
- Run outs
- Stumpings

## Update Timing
Do not permanently update career stats after every ball. Finalize after match completion.

## Correction After Completion
If a completed match is corrected:
1. Mark affected stats stale.
2. Recalculate player match stats from events.
3. Rebuild affected career stats.
4. Audit the correction.

## Leaderboards
MVP leaderboards:
- Most runs
- Highest score
- Most wickets
- Best economy minimum balls
- Most sixes
- MVP points
