CREATE TABLE "ScoringCommand" (
  "id" TEXT NOT NULL,
  "matchId" TEXT NOT NULL,
  "commandId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "payloadHash" TEXT NOT NULL,
  "response" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ScoringCommand_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ScoringCommand_matchId_commandId_key" ON "ScoringCommand"("matchId", "commandId");
ALTER TABLE "ScoringCommand" ADD CONSTRAINT "ScoringCommand_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
