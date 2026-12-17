-- Phase 1: match version/epoch fencing, dual extras, free-hit snapshot fields, outbox.

ALTER TABLE "Match" ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Match" ADD COLUMN IF NOT EXISTS "scorerEpoch" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Match" ADD COLUMN IF NOT EXISTS "resultMessage" TEXT;

ALTER TABLE "BallEvent" ADD COLUMN IF NOT EXISTS "associatedExtrasType" "ExtrasType";
ALTER TABLE "BallEvent" ADD COLUMN IF NOT EXISTS "associatedExtrasRuns" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "BallEvent" ADD COLUMN IF NOT EXISTS "newBatterId" TEXT;

ALTER TABLE "MatchState" ADD COLUMN IF NOT EXISTS "countedBalls" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "MatchState" ADD COLUMN IF NOT EXISTS "freeHitPending" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "MatchState" ADD COLUMN IF NOT EXISTS "awaitingNewBatter" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "MatchState" ADD COLUMN IF NOT EXISTS "vacantEnd" TEXT;

CREATE TABLE IF NOT EXISTS "OutboxMessage" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "topic" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "OutboxMessage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "OutboxMessage_publishedAt_createdAt_idx" ON "OutboxMessage"("publishedAt", "createdAt");
CREATE INDEX IF NOT EXISTS "OutboxMessage_matchId_version_idx" ON "OutboxMessage"("matchId", "version");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'OutboxMessage_matchId_fkey'
  ) THEN
    ALTER TABLE "OutboxMessage"
      ADD CONSTRAINT "OutboxMessage_matchId_fkey"
      FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
