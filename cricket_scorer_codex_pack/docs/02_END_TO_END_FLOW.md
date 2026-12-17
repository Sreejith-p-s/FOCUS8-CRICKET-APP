# End-to-End Flow

## Match Setup Flow
```txt
Organizer logs in
  -> Creates/chooses Team A and Team B
  -> Adds/selects players
  -> Creates match with venue, overs, ball type, rules
  -> Selects playing XI
  -> Records toss winner and decision
  -> Assigns scorer/umpire
  -> Starts first innings
  -> App generates public live match link
```

## Scoring Flow
```txt
Scorer opens scoring console
  -> Selects striker, non-striker, bowler
  -> Taps scoring action for each delivery
  -> API validates permission and input
  -> API calls cricket-core
  -> BallEvent is saved
  -> MatchState is updated
  -> AuditLog is written
  -> Realtime update is emitted
  -> Public viewers see score update
```

## Public Viewer Flow
```txt
Viewer receives WhatsApp/live link
  -> Opens /live/:matchCode
  -> Sees score without login
  -> Subscribes to realtime match room
  -> Receives score updates
  -> Can view scorecard and result
```

## Match Completion Flow
```txt
Scorer ends innings or match
  -> cricket-core calculates result
  -> API finalizes match state
  -> PlayerMatchStats are generated
  -> PlayerCareerStats are updated
  -> AuditLog is written
  -> Result is shown publicly
```

## Correction Flow
Corrections must not silently delete history.

```txt
Scorer/admin chooses edit/undo
  -> System validates permission
  -> CorrectionEvent is created
  -> Affected score is recalculated from events
  -> MatchState is updated
  -> AuditLog stores old and new values
  -> Realtime correction update is emitted
```
