# Database Schema - Prisma

## Database
Use PostgreSQL.

## Core Models
```prisma
model User {
  id           String   @id @default(cuid())
  name         String
  email        String   @unique
  passwordHash String
  role         UserRole
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
}

enum UserRole {
  SUPER_ADMIN
  ORGANIZER
  SCORER
  TEAM_CAPTAIN
  PLAYER
}

model Team {
  id          String   @id @default(cuid())
  name        String
  shortName   String?
  logoUrl     String?
  createdById String
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}

model Player {
  id            String   @id @default(cuid())
  name          String
  phone         String?
  photoUrl      String?
  battingStyle  String?
  bowlingStyle  String?
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
}

model TeamPlayer {
  id        String   @id @default(cuid())
  teamId    String
  playerId  String
  role      String?
  createdAt DateTime @default(now())

  @@unique([teamId, playerId])
  @@index([playerId])
}

model Match {
  id             String      @id @default(cuid())
  matchCode      String      @unique
  teamAId        String
  teamBId        String
  venue          String?
  overs          Int
  matchType      String
  status         MatchStatus @default(DRAFT)
  tossWinnerId   String?
  tossDecision   TossDecision?
  rulesProfile   Json
  createdById    String
  scorerId       String?
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  @@index([matchCode])
  @@index([status])
}

enum MatchStatus {
  DRAFT
  READY
  LIVE
  INNINGS_BREAK
  COMPLETED
  ABANDONED
}

enum TossDecision {
  BAT
  BOWL
}

model MatchPlayer {
  id       String @id @default(cuid())
  matchId  String
  teamId   String
  playerId String
  role     String?

  @@unique([matchId, playerId])
  @@index([matchId, teamId])
}

model Innings {
  id            String        @id @default(cuid())
  matchId       String
  inningsNumber Int
  battingTeamId String
  bowlingTeamId String
  status        InningsStatus @default(NOT_STARTED)
  target        Int?
  startedAt     DateTime?
  endedAt       DateTime?

  @@unique([matchId, inningsNumber])
  @@index([matchId, status])
}

enum InningsStatus {
  NOT_STARTED
  LIVE
  COMPLETED
}

model BallEvent {
  id              String   @id @default(cuid())
  matchId          String
  inningsId        String
  sequenceNumber   Int
  overNumber       Int
  ballInOver       Int
  legalBallNumber  Int?
  strikerId        String
  nonStrikerId     String
  bowlerId         String
  runsBatter       Int      @default(0)
  extrasType       ExtrasType?
  extrasRuns       Int      @default(0)
  isLegalBall      Boolean
  wicketType       WicketType?
  outPlayerId      String?
  fielderId        String?
  rawInput         Json
  createdById      String
  createdAt        DateTime @default(now())
  isVoided         Boolean  @default(false)
  voidedByEventId  String?

  @@unique([inningsId, sequenceNumber])
  @@index([matchId, inningsId])
  @@index([strikerId])
  @@index([bowlerId])
}

enum ExtrasType {
  WIDE
  NO_BALL
  BYE
  LEG_BYE
}

enum WicketType {
  BOWLED
  CAUGHT
  LBW
  STUMPED
  RUN_OUT
  HIT_WICKET
  RETIRED_OUT
  RETIRED_HURT
}

model MatchState {
  id             String   @id @default(cuid())
  matchId         String   @unique
  inningsId       String?
  battingTeamId   String?
  bowlingTeamId   String?
  score           Int      @default(0)
  wickets         Int      @default(0)
  legalBalls      Int      @default(0)
  oversText       String   @default("0.0")
  strikerId       String?
  nonStrikerId    String?
  bowlerId        String?
  target          Int?
  requiredRuns    Int?
  ballsRemaining  Int?
  status          MatchStatus
  snapshot        Json
  updatedAt       DateTime @updatedAt
}

model AuditLog {
  id          String   @id @default(cuid())
  actorUserId String?
  action      String
  entityType  String
  entityId    String
  matchId     String?
  before      Json?
  after       Json?
  ipAddress   String?
  userAgent   String?
  createdAt   DateTime @default(now())

  @@index([matchId])
  @@index([actorUserId])
  @@index([createdAt])
}
```

## Additional Models
Add as implementation progresses:
- `PlayerMatchStats`
- `PlayerCareerStats`
- `Tournament`
- `TournamentTeam`
- `RefreshToken`
- `CorrectionEvent` if separate from audit logs.

## Indexing Rules
- `Match.matchCode` unique and indexed.
- `BallEvent.matchId + inningsId` indexed.
- `BallEvent.inningsId + sequenceNumber` unique.
- `PlayerCareerStats.playerId` unique.
- `AuditLog.matchId` indexed.
