import { PrismaClient, UserRole } from "@prisma/client";

const prisma = new PrismaClient();

const rulesProfile = {
  ballsPerOver: 6,
  maxOvers: 10,
  playersPerSide: 8,
  lastManBatting: false,
  allowRetiredOut: true,
  wideCountsAsLegalBall: false,
  noBallCountsAsLegalBall: false,
  superOverEnabled: false,
};

interface SeedPlayerSpec {
  id: string;
  name: string;
  battingStyle: string;
  bowlingStyle?: string;
  role: string;
}

interface SeedTeamSpec {
  id: string;
  name: string;
  shortName: string;
  players: SeedPlayerSpec[];
}

const SEED_TEAMS: SeedTeamSpec[] = [
  {
    id: "seed-team-focus",
    name: "Focus Strikers",
    shortName: "FCS",
    players: [
      {
        id: "seed-player-rahul",
        name: "Rahul Sharma",
        battingStyle: "Right-hand bat",
        role: "CAPTAIN",
      },
      {
        id: "seed-player-ajay",
        name: "Ajay Kumar",
        battingStyle: "Left-hand bat",
        role: "WICKETKEEPER",
      },
      {
        id: "seed-player-vikram",
        name: "Vikram Singh",
        battingStyle: "Right-hand bat",
        bowlingStyle: "Right-arm medium",
        role: "ALL_ROUNDER",
      },
      {
        id: "seed-player-manoj",
        name: "Manoj Patel",
        battingStyle: "Right-hand bat",
        bowlingStyle: "Right-arm offbreak",
        role: "BOWLER",
      },
      {
        id: "seed-player-rohit",
        name: "Rohit Verma",
        battingStyle: "Left-hand bat",
        bowlingStyle: "Left-arm fast-medium",
        role: "BOWLER",
      },
    ],
  },
  {
    id: "seed-team-rivals",
    name: "Local Rivals",
    shortName: "LCR",
    players: [
      {
        id: "seed-player-kiran",
        name: "Kiran Rao",
        battingStyle: "Right-hand bat",
        role: "CAPTAIN",
      },
      {
        id: "seed-player-suresh",
        name: "Suresh Nair",
        battingStyle: "Right-hand bat",
        role: "WICKETKEEPER",
      },
      {
        id: "seed-player-imran",
        name: "Imran Khan",
        battingStyle: "Left-hand bat",
        bowlingStyle: "Left-arm orthodox",
        role: "ALL_ROUNDER",
      },
      {
        id: "seed-player-dev",
        name: "Dev Mehta",
        battingStyle: "Right-hand bat",
        bowlingStyle: "Right-arm fast",
        role: "BOWLER",
      },
      {
        id: "seed-player-arjun",
        name: "Arjun Reddy",
        battingStyle: "Right-hand bat",
        bowlingStyle: "Right-arm legbreak",
        role: "ALL_ROUNDER",
      },
    ],
  },
  {
    id: "seed-team-titans",
    name: "Metro Titans",
    shortName: "MTT",
    players: [
      {
        id: "seed-player-karthik",
        name: "Karthik Iyer",
        battingStyle: "Right-hand bat",
        role: "CAPTAIN",
      },
      {
        id: "seed-player-naveen",
        name: "Naveen Joshi",
        battingStyle: "Left-hand bat",
        role: "WICKETKEEPER",
      },
      {
        id: "seed-player-pruthvi",
        name: "Pruthvi Gowda",
        battingStyle: "Right-hand bat",
        bowlingStyle: "Right-arm medium",
        role: "ALL_ROUNDER",
      },
      {
        id: "seed-player-ramesh",
        name: "Ramesh Babu",
        battingStyle: "Right-hand bat",
        bowlingStyle: "Right-arm offbreak",
        role: "BOWLER",
      },
      {
        id: "seed-player-deepak",
        name: "Deepak Deshmukh",
        battingStyle: "Left-hand bat",
        bowlingStyle: "Left-arm fast",
        role: "BOWLER",
      },
    ],
  },
  {
    id: "seed-team-royals",
    name: "Royal Chargers",
    shortName: "RYC",
    players: [
      {
        id: "seed-player-aditya",
        name: "Aditya Kulkarni",
        battingStyle: "Right-hand bat",
        role: "CAPTAIN",
      },
      {
        id: "seed-player-varun",
        name: "Varun Hegde",
        battingStyle: "Right-hand bat",
        role: "WICKETKEEPER",
      },
      {
        id: "seed-player-siddharth",
        name: "Siddharth Menon",
        battingStyle: "Left-hand bat",
        bowlingStyle: "Slow left-arm orthodox",
        role: "ALL_ROUNDER",
      },
      {
        id: "seed-player-nitin",
        name: "Nitin Shetty",
        battingStyle: "Right-hand bat",
        bowlingStyle: "Right-arm fast-medium",
        role: "BOWLER",
      },
      {
        id: "seed-player-akash",
        name: "Akash Bhat",
        battingStyle: "Right-hand bat",
        bowlingStyle: "Right-arm legbreak",
        role: "BOWLER",
      },
    ],
  },
];

async function main(): Promise<void> {
  const admin = await prisma.user.upsert({
    where: { email: "admin@cricketscorer.local" },
    update: {},
    create: {
      name: "Admin User",
      email: "admin@cricketscorer.local",
      passwordHash:
        "$2b$12$yBRnjKBAbfWnCN9IuBJfUuSBMGa0i04OT5Vh2CL9kCJKIhaZ7AKpS",
      role: UserRole.SUPER_ADMIN,
    },
  });

  const scorer = await prisma.user.upsert({
    where: { email: "scorer@cricketscorer.local" },
    update: {},
    create: {
      name: "Seed Scorer",
      email: "scorer@cricketscorer.local",
      passwordHash:
        "$2b$12$EtGQcTV7aZMYmEmQh4bN/.5ra8IDM1tfIfZEOLU2RC1LtohNjqvTO",
      role: UserRole.SCORER,
    },
  });

  const seededTeams = new Map<
    string,
    { id: string; players: Array<{ id: string }> }
  >();

  for (const teamSpec of SEED_TEAMS) {
    const team = await prisma.team.upsert({
      where: { id: teamSpec.id },
      update: {
        name: teamSpec.name,
        shortName: teamSpec.shortName,
      },
      create: {
        id: teamSpec.id,
        name: teamSpec.name,
        shortName: teamSpec.shortName,
        createdById: admin.id,
      },
    });

    const players = await upsertPlayers(teamSpec.players, admin.id);
    await attachPlayers(team.id, players, teamSpec.players);
    seededTeams.set(teamSpec.id, { id: team.id, players });
  }

  const teamA = seededTeams.get("seed-team-focus")!;
  const teamB = seededTeams.get("seed-team-rivals")!;

  const match = await prisma.match.upsert({
    where: { matchCode: "FCS-LCR-001" },
    update: {},
    create: {
      matchCode: "FCS-LCR-001",
      teamAId: teamA.id,
      teamBId: teamB.id,
      venue: "Seed Ground",
      overs: 10,
      matchType: "T10",
      status: "READY",
      rulesProfile,
      createdById: admin.id,
      scorerId: scorer.id,
    },
  });

  const initialMatchPlayers: Array<{ teamId: string; playerId: string }> = [
    ...teamA.players
      .slice(0, 4)
      .map((p) => ({ teamId: teamA.id, playerId: p.id })),
    ...teamB.players
      .slice(0, 4)
      .map((p) => ({ teamId: teamB.id, playerId: p.id })),
  ];

  for (const entry of initialMatchPlayers) {
    await prisma.matchPlayer.upsert({
      where: {
        matchId_playerId: {
          matchId: match.id,
          playerId: entry.playerId,
        },
      },
      update: {},
      create: {
        matchId: match.id,
        teamId: entry.teamId,
        playerId: entry.playerId,
      },
    });
  }
}

async function upsertPlayers(
  players: SeedPlayerSpec[],
  createdById: string,
): Promise<Array<{ id: string }>> {
  const created: Array<{ id: string }> = [];

  for (const player of players) {
    created.push(
      await prisma.player.upsert({
        where: { id: player.id },
        update: {
          name: player.name,
          battingStyle: player.battingStyle,
          bowlingStyle: player.bowlingStyle ?? null,
        },
        create: {
          id: player.id,
          name: player.name,
          battingStyle: player.battingStyle,
          bowlingStyle: player.bowlingStyle ?? null,
          createdById,
        },
        select: { id: true },
      }),
    );
  }

  return created;
}

async function attachPlayers(
  teamId: string,
  players: Array<{ id: string }>,
  specs: SeedPlayerSpec[],
): Promise<void> {
  for (let idx = 0; idx < players.length; idx += 1) {
    const player = players[idx];
    const spec = specs[idx];
    await prisma.teamPlayer.upsert({
      where: {
        teamId_playerId: {
          teamId,
          playerId: player.id,
        },
      },
      update: {
        role: spec.role,
      },
      create: {
        teamId,
        playerId: player.id,
        role: spec.role,
      },
    });
  }
}

main()
  .finally(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
