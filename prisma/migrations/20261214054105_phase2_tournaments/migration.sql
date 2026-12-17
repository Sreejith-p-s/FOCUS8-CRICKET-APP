-- CreateEnum
CREATE TYPE "TournamentFormat" AS ENUM ('ROUND_ROBIN', 'KNOCKOUT', 'GROUP_PLAYOFF');

-- CreateEnum
CREATE TYPE "TournamentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'LIVE', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "FixtureStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'LIVE', 'COMPLETED', 'ABANDONED', 'WALKOVER');

-- CreateTable
CREATE TABLE "Tournament" (
    "id" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "format" "TournamentFormat" NOT NULL DEFAULT 'ROUND_ROBIN',
    "status" "TournamentStatus" NOT NULL DEFAULT 'DRAFT',
    "rulesVersion" INTEGER NOT NULL DEFAULT 1,
    "rulesConfig" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tournament_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentEntry" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "seed" INTEGER,
    "entryStatus" TEXT NOT NULL DEFAULT 'APPROVED',
    "ownerUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TournamentEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EligibilityRoster" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'ELIGIBLE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EligibilityRoster_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentStage" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "stageOrder" INTEGER NOT NULL,
    "groupName" TEXT,
    "qualificationPolicy" JSONB NOT NULL DEFAULT '{}',
    "isLocked" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TournamentStage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VenueSlot" (
    "id" TEXT NOT NULL,
    "venueId" TEXT NOT NULL,
    "venueName" TEXT NOT NULL,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "available" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "VenueSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Fixture" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "teamAId" TEXT,
    "teamBId" TEXT,
    "sourceSeedA" TEXT,
    "sourceSeedB" TEXT,
    "venueSlotId" TEXT,
    "scheduledAt" TIMESTAMP(3),
    "status" "FixtureStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Fixture_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FixtureMatchAttempt" (
    "id" TEXT NOT NULL,
    "fixtureId" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "effective" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FixtureMatchAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResultContribution" (
    "id" TEXT NOT NULL,
    "fixtureId" TEXT NOT NULL,
    "resultRevision" INTEGER NOT NULL DEFAULT 1,
    "winnerTeamId" TEXT,
    "isTie" BOOLEAN NOT NULL DEFAULT false,
    "isNoResult" BOOLEAN NOT NULL DEFAULT false,
    "teamAPoints" INTEGER NOT NULL DEFAULT 0,
    "teamBPoints" INTEGER NOT NULL DEFAULT 0,
    "teamARunsFor" INTEGER NOT NULL DEFAULT 0,
    "teamABallsFor" INTEGER NOT NULL DEFAULT 0,
    "teamARunsAgn" INTEGER NOT NULL DEFAULT 0,
    "teamABallsAgn" INTEGER NOT NULL DEFAULT 0,
    "teamBRunsFor" INTEGER NOT NULL DEFAULT 0,
    "teamBBallsFor" INTEGER NOT NULL DEFAULT 0,
    "teamBRunsAgn" INTEGER NOT NULL DEFAULT 0,
    "teamBBallsAgn" INTEGER NOT NULL DEFAULT 0,
    "effective" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResultContribution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StandingsSnapshot" (
    "id" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "sourceRevision" INTEGER NOT NULL DEFAULT 1,
    "ranks" JSONB NOT NULL,
    "explanation" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StandingsSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdvancementDecision" (
    "id" TEXT NOT NULL,
    "standingsSnapshotId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "seed" INTEGER NOT NULL,
    "approverUserId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdvancementDecision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Tournament_ownerUserId_idx" ON "Tournament"("ownerUserId");

-- CreateIndex
CREATE INDEX "Tournament_status_idx" ON "Tournament"("status");

-- CreateIndex
CREATE INDEX "TournamentEntry_tournamentId_idx" ON "TournamentEntry"("tournamentId");

-- CreateIndex
CREATE INDEX "TournamentEntry_teamId_idx" ON "TournamentEntry"("teamId");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentEntry_tournamentId_teamId_key" ON "TournamentEntry"("tournamentId", "teamId");

-- CreateIndex
CREATE INDEX "EligibilityRoster_entryId_idx" ON "EligibilityRoster"("entryId");

-- CreateIndex
CREATE INDEX "EligibilityRoster_playerId_idx" ON "EligibilityRoster"("playerId");

-- CreateIndex
CREATE UNIQUE INDEX "EligibilityRoster_entryId_playerId_revision_key" ON "EligibilityRoster"("entryId", "playerId", "revision");

-- CreateIndex
CREATE INDEX "TournamentStage_tournamentId_idx" ON "TournamentStage"("tournamentId");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentStage_tournamentId_stageOrder_groupName_key" ON "TournamentStage"("tournamentId", "stageOrder", "groupName");

-- CreateIndex
CREATE INDEX "VenueSlot_venueId_startTime_endTime_idx" ON "VenueSlot"("venueId", "startTime", "endTime");

-- CreateIndex
CREATE INDEX "Fixture_tournamentId_idx" ON "Fixture"("tournamentId");

-- CreateIndex
CREATE INDEX "Fixture_stageId_idx" ON "Fixture"("stageId");

-- CreateIndex
CREATE INDEX "Fixture_venueSlotId_idx" ON "Fixture"("venueSlotId");

-- CreateIndex
CREATE INDEX "Fixture_status_idx" ON "Fixture"("status");

-- CreateIndex
CREATE INDEX "FixtureMatchAttempt_matchId_idx" ON "FixtureMatchAttempt"("matchId");

-- CreateIndex
CREATE UNIQUE INDEX "FixtureMatchAttempt_fixtureId_matchId_key" ON "FixtureMatchAttempt"("fixtureId", "matchId");

-- CreateIndex
CREATE INDEX "ResultContribution_fixtureId_effective_idx" ON "ResultContribution"("fixtureId", "effective");

-- CreateIndex
CREATE UNIQUE INDEX "ResultContribution_fixtureId_resultRevision_key" ON "ResultContribution"("fixtureId", "resultRevision");

-- CreateIndex
CREATE INDEX "StandingsSnapshot_stageId_sourceRevision_idx" ON "StandingsSnapshot"("stageId", "sourceRevision");

-- CreateIndex
CREATE INDEX "AdvancementDecision_standingsSnapshotId_idx" ON "AdvancementDecision"("standingsSnapshotId");

-- AddForeignKey
ALTER TABLE "TournamentEntry" ADD CONSTRAINT "TournamentEntry_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EligibilityRoster" ADD CONSTRAINT "EligibilityRoster_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "TournamentEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentStage" ADD CONSTRAINT "TournamentStage_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fixture" ADD CONSTRAINT "Fixture_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fixture" ADD CONSTRAINT "Fixture_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fixture" ADD CONSTRAINT "Fixture_venueSlotId_fkey" FOREIGN KEY ("venueSlotId") REFERENCES "VenueSlot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FixtureMatchAttempt" ADD CONSTRAINT "FixtureMatchAttempt_fixtureId_fkey" FOREIGN KEY ("fixtureId") REFERENCES "Fixture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResultContribution" ADD CONSTRAINT "ResultContribution_fixtureId_fkey" FOREIGN KEY ("fixtureId") REFERENCES "Fixture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StandingsSnapshot" ADD CONSTRAINT "StandingsSnapshot_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "TournamentStage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdvancementDecision" ADD CONSTRAINT "AdvancementDecision_standingsSnapshotId_fkey" FOREIGN KEY ("standingsSnapshotId") REFERENCES "StandingsSnapshot"("id") ON DELETE CASCADE ON UPDATE CASCADE;
