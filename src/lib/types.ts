export type Role = "host" | "contestant" | "guesser" | "lobby";
export type Phase =
  | "lobby"
  | "answering"
  | "explaining"
  | "voting"
  | "reveal"
  | "decision"
  | "run_over";
export type Vote = "truth" | "bluff";
export type Tier = "easy" | "medium" | "hard" | "wildcard";

export type TriviaQuestion = {
  id: string;
  tier: Tier;
  prompt: string;
  choices: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
};

export type Player = {
  id: string;
  tokenHash: string;
  name: string;
  role: Role;
  connectedAt: number;
  lastSeen: number;
};

export type ScoreRow = {
  playerId: string;
  name: string;
  hotSeatPoints: number;
  guesserPoints: number;
  totalPoints: number;
  callsCorrect: number;
  callsTotal: number;
};

export type RoundState = {
  question: TriviaQuestion;
  claimedIndex: number | null;
  contestantCorrect: boolean | null;
  votes: Record<string, Vote>;
  revealed: boolean;
  climbed: boolean | null;
  caught: boolean | null;
  truthVotes: number | null;
};

export type RoomState = {
  code: string;
  createdAt: number;
  updatedAt: number;
  phase: Phase;
  players: Player[];
  scores: Record<string, ScoreRow>;
  usedQuestionIds: string[];
  customQuestions: TriviaQuestion[];
  currentRung: number;
  runPoints: number;
  bankedThisRun: number;
  round: RoundState | null;
  lastSafeHaven: number;
  hostNote: string;
  roundNumber: number;
};

export type PublicPlayer = {
  id: string;
  name: string;
  role: Role;
  online: boolean;
  voted: boolean;
};

export type PublicView = {
  code: string;
  phase: Phase;
  you: { id: string; name: string; role: Role };
  players: PublicPlayer[];
  scores: ScoreRow[];
  ladder: { points: number; safeHaven: boolean; label: string }[];
  currentRung: number;
  runPoints: number;
  lastSafeHaven: number;
  roundNumber: number;
  question: { prompt: string; choices: string[]; tier: Tier } | null;
  claimedIndex: number | null;
  claimedAnswer: string | null;
  secretResult: "right" | "wrong" | null;
  votesLocked: number;
  guesserCount: number;
  reveal: {
    votes: { playerId: string; name: string; vote: Vote; accurate: boolean }[];
    correctIndex: number;
    correctAnswer: string;
    claimedIndex: number;
    claimedAnswer: string;
    toldTruth: boolean;
    climbed: boolean;
    caught: boolean;
    truthVotes: number;
  } | null;
  canStart: boolean;
  unusedQuestions: number;
  hostNote: string;
  seats: { host: number; contestant: number; guesser: number };
  hostCorrectIndex: number | null;
  hostVotes: { playerId: string; name: string; vote: Vote | null }[] | null;
};

export type StageCriticCard = {
  playerId: string;
  name: string;
  locked: boolean;
  vote: Vote | null;
};

export type StageView = {
  code: string;
  phase: Phase;
  players: PublicPlayer[];
  scores: ScoreRow[];
  ladder: { points: number; safeHaven: boolean; label: string }[];
  currentRung: number;
  runPoints: number;
  lastSafeHaven: number;
  roundNumber: number;
  question: { prompt: string; choices: string[]; tier: Tier } | null;
  claimedIndex: number | null;
  claimedAnswer: string | null;
  criticCards: StageCriticCard[];
  votesLocked: number;
  votesRevealed: boolean;
  reveal: PublicView["reveal"];
  canStart: boolean;
  seats: { host: number; contestant: number; guesser: number };
  hostNote: string;
  contestantName: string | null;
};
