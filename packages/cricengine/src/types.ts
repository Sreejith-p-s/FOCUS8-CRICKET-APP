export type ExtrasType = "WIDE" | "NO_BALL" | "BYE" | "LEG_BYE";

export type AssociatedExtrasType = "BYE" | "LEG_BYE";

export type WicketType =
  | "BOWLED"
  | "CAUGHT"
  | "LBW"
  | "STUMPED"
  | "RUN_OUT"
  | "HIT_WICKET"
  | "RETIRED_OUT"
  | "RETIRED_HURT";

export type InningsStatus = "NOT_STARTED" | "LIVE" | "COMPLETED";

export type MatchResultType =
  "NOT_DECIDED" | "WIN_BY_RUNS" | "WIN_BY_WICKETS" | "TIE";

export type Wicket = {
  type: WicketType;
  outPlayerId: string;
  fielderId?: string;
};

export type BallEvent = {
  id?: string;
  matchId?: string;
  inningsId?: string;
  sequenceNumber?: number;
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  runsBatter: number;
  extrasType: ExtrasType | null;
  extrasRuns: number;
  /** Secondary extras on a no-ball (byes / leg-byes). */
  associatedExtrasType?: AssociatedExtrasType | null;
  associatedExtrasRuns?: number;
  isLegalBall?: boolean;
  isBoundary?: boolean | undefined;
  /** Replacement batter after a dismissal or retirement. */
  newBatterId?: string;
  wicket: Wicket | null;
  createdById?: string;
  createdAt?: string;
  isVoided?: boolean;
};

export type RuleProfile = {
  ballsPerOver: number;
  maxOvers: number;
  playersPerSide: number;
  lastManBatting: boolean;
  allowRetiredOut: boolean;
  wideCountsAsLegalBall: boolean;
  noBallCountsAsLegalBall: boolean;
  superOverEnabled: boolean;
  /** When true, a no-ball sets a pending free hit. */
  freeHitEnabled: boolean;
  /** Null disables bowler overs quotas. */
  maxOversPerBowler: number | null;
  /** When false, a bowler cannot bowl consecutive overs. */
  allowConsecutiveOvers?: boolean | undefined;
};

export type MatchState = {
  inningsNumber: number;
  battingTeamId?: string;
  bowlingTeamId?: string;
  score: number;
  wickets: number;
  legalBalls: number;
  /** Deliveries that count toward the innings quota (standard = legal balls). */
  countedBalls: number;
  oversText: string;
  strikerId: string;
  nonStrikerId: string;
  bowlerId?: string;
  target?: number;
  requiredRuns?: number;
  ballsRemaining?: number;
  freeHitPending: boolean;
  awaitingNewBatter: boolean;
  /** Which end needs a replacement when awaitingNewBatter is true. */
  vacantEnd: "striker" | "nonStriker" | null;
  /** Legal balls bowled by each bowler in this innings. */
  bowlerBalls: Record<string, number>;
  /** Bowler who completed the previous over (for consecutive-over checks). */
  previousOverBowlerId?: string | null | undefined;
  /** True right after an over ends until a bowler starts the next over. */
  awaitingNewBowler?: boolean | undefined;
  /** Batters dismissed (excluding RETIRED_HURT). */
  dismissedBatterIds?: string[] | undefined;
  /** Batters currently retired hurt (eligible to return). */
  retiredHurtBatterIds?: string[] | undefined;
  status: InningsStatus;
  isInningsComplete: boolean;
  lastOver: string[];
};

export type ValidationResult = {
  valid: boolean;
  errors: string[];
};

export type ApplyBallEventInput = {
  currentState: MatchState;
  event: BallEvent;
  rules: RuleProfile;
  battingSquadIds?: string[] | undefined;
  bowlingSquadIds?: string[] | undefined;
};

export type ApplyBallEventResult = {
  nextState: MatchState;
  normalizedEvent: BallEvent & { isLegalBall: boolean };
  displayEvent: string;
  validationErrors: string[];
};

export type RecalculateInput = {
  initialState: MatchState;
  events: BallEvent[];
  rules: RuleProfile;
  battingSquadIds?: string[] | undefined;
};

export type RecalculateResult = {
  state: MatchState;
  events: Array<BallEvent & { isLegalBall: boolean }>;
};

export type CorrectionConflictKind =
  | "STRIKE_MISMATCH"
  | "BATTER_NOT_AT_CREASE"
  | "INNINGS_ALREADY_COMPLETE"
  | "VALIDATION_ERROR";

export type CorrectionConflict = {
  sequenceNumber: number;
  eventId?: string | undefined;
  kind: CorrectionConflictKind;
  expectedStrikerId: string;
  expectedNonStrikerId: string;
  recordedStrikerId: string;
  recordedNonStrikerId: string;
  message: string;
};

export type CorrectionResolutionMode = "STRICT" | "REALIGN_STRIKE";

export type PreviewCorrectionInput = {
  initialState: MatchState;
  events: BallEvent[];
  rules: RuleProfile;
  targetSequenceNumber: number;
  resolutionMode?: CorrectionResolutionMode;
  battingSquadIds?: string[] | undefined;
};

export type PreviewCorrectionResult = {
  hasConflicts: boolean;
  conflicts: CorrectionConflict[];
  state: MatchState;
  resolvedEvents: Array<BallEvent & { isLegalBall: boolean }>;
};

export type ScorecardInput = {
  events: BallEvent[];
  rules: RuleProfile;
};

export type BatterScore = {
  playerId: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
  dismissalType: WicketType | null;
  strikeRate: number;
};

export type BowlerFigures = {
  playerId: string;
  balls: number;
  overs: string;
  runs: number;
  wickets: number;
  wides: number;
  noBalls: number;
  economy: number;
};

export type ExtrasSummary = {
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
  total: number;
};

export type Scorecard = {
  total: number;
  wickets: number;
  legalBalls: number;
  countedBalls: number;
  overs: string;
  batters: BatterScore[];
  bowlers: BowlerFigures[];
  extras: ExtrasSummary;
  fallOfWickets: Array<{ score: number; wicket: number; playerId: string }>;
};

export type PlayerMatchStatsInput = {
  events: BallEvent[];
  rules: RuleProfile;
};

export type PlayerMatchStats = {
  playerId: string;
  batting: {
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    strikeRate: number;
    out: boolean;
    dismissalType: WicketType | null;
  };
  bowling: {
    balls: number;
    overs: string;
    runsConceded: number;
    wickets: number;
    economy: number;
    wides: number;
    noBalls: number;
  };
  fielding: {
    catches: number;
    runOuts: number;
    stumpings: number;
  };
};

export type ResultInput = {
  firstInnings: Pick<MatchState, "score" | "wickets"> & {
    battingTeamId: string;
  };
  secondInnings: Pick<MatchState, "score" | "wickets"> & {
    battingTeamId: string;
  };
  rules: RuleProfile;
  secondInningsSquadSize?: number | undefined;
};

export type MatchResult = {
  type: MatchResultType;
  winnerTeamId: string | null;
  margin: number | null;
  message: string;
};

export type ValidateBallEventInput = {
  event: BallEvent;
  rules: RuleProfile;
  currentState?: MatchState;
};
