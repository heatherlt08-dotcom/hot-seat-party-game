import { GUESSER_REWARD, LADDER, safeHavenForRung, suggestedTier } from "./ladder";
import { TRIVIA } from "./trivia";
import type {
  Player,
  PublicView,
  Role,
  RoomState,
  ScoreRow,
  StageView,
  Tier,
  TriviaQuestion,
  Vote,
} from "./types";
import { cleanName, hashToken, newId, newToken } from "./crypto";

const ONLINE_MS = 12_000;
const MIN_CRITICS = 1;
const MAX_CRITICS = 8;

function criticsReady(count: number): boolean {
  return count >= MIN_CRITICS && count <= MAX_CRITICS;
}

function truthVotesNeeded(criticCount: number): number {
  return Math.ceil(criticCount / 2);
}

export class GameError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function now(): number {
  return Date.now();
}

function emptyScore(player: Player): ScoreRow {
  return {
    playerId: player.id,
    name: player.name,
    hotSeatPoints: 0,
    guesserPoints: 0,
    totalPoints: 0,
    callsCorrect: 0,
    callsTotal: 0,
  };
}

function refreshTotals(score: ScoreRow): void {
  score.totalPoints = score.hotSeatPoints + score.guesserPoints;
}

export function createEmptyRoomState(code: string): RoomState {
  return {
    code,
    createdAt: now(),
    updatedAt: now(),
    phase: "lobby",
    players: [],
    scores: {},
    usedQuestionIds: [],
    customQuestions: [],
    currentRung: -1,
    runPoints: 0,
    bankedThisRun: 0,
    round: null,
    lastSafeHaven: 0,
    hostNote: "Scan the QR code. Everyone picks Host, Contestant, or Critic on their phone.",
    roundNumber: 0,
  };
}

export function createRoomState(code: string, hostName: string): { state: RoomState; playerId: string; token: string } {
  const token = newToken();
  const host: Player = {
    id: newId(),
    tokenHash: hashToken(token),
    name: cleanName(hostName) || "Player",
    role: "lobby",
    connectedAt: now(),
    lastSeen: now(),
  };
  const state: RoomState = {
    code,
    createdAt: now(),
    updatedAt: now(),
    phase: "lobby",
    players: [host],
    scores: { [host.id]: emptyScore(host) },
    usedQuestionIds: [],
    customQuestions: [],
    currentRung: -1,
    runPoints: 0,
    bankedThisRun: 0,
    round: null,
    lastSafeHaven: 0,
    hostNote: "Pick your seat. Anyone can claim Host, Contestant, or Critic.",
    roundNumber: 0,
  };
  return { state, playerId: host.id, token };
}

export function findPlayer(state: RoomState, playerId: string, token: string): Player {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.tokenHash !== hashToken(token)) {
    throw new GameError("Could not reconnect. Join again with your name.", 401);
  }
  player.lastSeen = now();
  return player;
}

export function joinRoom(state: RoomState, name: string, existing?: { playerId: string; token: string }): { playerId: string; token: string } {
  if (existing?.playerId && existing.token) {
    const player = state.players.find((p) => p.id === existing.playerId);
    if (player && player.tokenHash === hashToken(existing.token)) {
      player.lastSeen = now();
      if (name) player.name = cleanName(name) || player.name;
      const score = state.scores[player.id];
      if (score) score.name = player.name;
      touch(state);
      return { playerId: player.id, token: existing.token };
    }
  }

  const cleaned = cleanName(name);
  if (cleaned.length < 1) throw new GameError("Enter a name to join.");
  if (state.players.length >= 12) throw new GameError("This room is full.");
  if (state.players.some((p) => p.name.toLowerCase() === cleaned.toLowerCase())) {
    throw new GameError("That name is already in this room.");
  }

  const token = newToken();
  const player: Player = {
    id: newId(),
    tokenHash: hashToken(token),
    name: cleaned,
    role: "lobby",
    connectedAt: now(),
    lastSeen: now(),
  };
  state.players.push(player);
  state.scores[player.id] = emptyScore(player);
  touch(state);
  return { playerId: player.id, token };
}

function seatsOpen(state: RoomState): boolean {
  return state.phase === "lobby" || state.phase === "run_over";
}

function hostOf(state: RoomState): Player | undefined {
  return state.players.find((p) => p.role === "host");
}

function applyRole(state: RoomState, target: Player, role: Role): void {
  if (target.role === role) return;
  if (role === "host") {
    const currentHost = hostOf(state);
    if (currentHost && currentHost.id !== target.id) {
      throw new GameError("The Host seat is filled. Ask them to step down first.");
    }
  }
  if (role === "contestant") {
    const current = state.players.find((p) => p.role === "contestant");
    if (current && current.id !== target.id) {
      throw new GameError("The Hot Seat is filled. Ask them to step out first.");
    }
  }
  if (role === "guesser") {
    const guessers = guessersOf(state).filter((p) => p.id !== target.id).length;
    if (guessers >= MAX_CRITICS) throw new GameError("All 8 Critic seats are filled.");
  }
  target.role = role;
}

export function claimRole(state: RoomState, actor: Player, role: Role): void {
  if (!seatsOpen(state)) {
    throw new GameError("Roles can change in the lobby or after a Hot Seat run.");
  }
  if (role !== "host" && role !== "contestant" && role !== "guesser" && role !== "lobby") {
    throw new GameError("Pick Host, Contestant, Critic, or Lobby.");
  }
  applyRole(state, actor, role);
  state.hostNote =
    role === "lobby"
      ? `${actor.name} stepped back to the Lobby.`
      : `${actor.name} claimed ${role === "contestant" ? "Contestant" : role === "guesser" ? "Critic" : "Host"}.`;
  touch(state);
}

function requireHost(player: Player): void {
  if (player.role !== "host") throw new GameError("Only the Host can do that.", 403);
}

function contestantOf(state: RoomState): Player {
  const contestant = state.players.find((p) => p.role === "contestant");
  if (!contestant) throw new GameError("Assign a Contestant first.");
  return contestant;
}

function guessersOf(state: RoomState): Player[] {
  return state.players.filter((p) => p.role === "guesser");
}

function touch(state: RoomState): void {
  state.updatedAt = now();
}

function allQuestions(state: RoomState): TriviaQuestion[] {
  return [...state.customQuestions, ...TRIVIA];
}

function pickQuestion(state: RoomState, tier?: Tier): TriviaQuestion {
  const unused = allQuestions(state).filter((q) => !state.usedQuestionIds.includes(q.id));
  const pool = unused.length > 0 ? unused : allQuestions(state);
  if (unused.length === 0) state.usedQuestionIds = [];
  const preferredTier = tier ?? suggestedTier(state.currentRung + 1);
  const preferred = pool.filter((q) => q.tier === preferredTier);
  const source = preferred.length > 0 ? preferred : pool;
  const question = source[Math.floor(Math.random() * source.length)];
  if (!question) throw new GameError("No questions available.");
  state.usedQuestionIds.push(question.id);
  return question;
}

export function setRole(state: RoomState, actor: Player, targetId: string, role: Role): void {
  if (!seatsOpen(state)) {
    throw new GameError("Roles can change in the lobby or after a Hot Seat run.");
  }
  const target = state.players.find((p) => p.id === targetId);
  if (!target) throw new GameError("Player not found.");
  if (actor.id !== target.id) requireHost(actor);
  if (role === "host" && actor.role === "host" && target.id !== actor.id) {
    actor.role = "lobby";
  }
  applyRole(state, target, role);
  touch(state);
}

export function startGame(state: RoomState, actor: Player): void {
  requireHost(actor);
  if (!seatsOpen(state) && state.phase !== "reveal") {
    throw new GameError("Start from the lobby or after a run.");
  }
  const contestant = state.players.find((p) => p.role === "contestant");
  const guessers = guessersOf(state);
  if (!hostOf(state)) throw new GameError("Someone needs to claim Host.");
  if (!contestant) throw new GameError("Pick a Contestant for the Hot Seat.");
  if (!criticsReady(guessers.length)) throw new GameError("Need 1 to 8 Critics to start.");
  if (state.phase === "run_over" || state.phase === "lobby") {
    state.currentRung = -1;
    state.runPoints = 0;
    state.bankedThisRun = 0;
    state.lastSafeHaven = 0;
    state.round = null;
  }
  startQuestion(state, actor);
}

export function startQuestion(state: RoomState, actor: Player, tier?: Tier): void {
  requireHost(actor);
  if (state.phase !== "lobby" && state.phase !== "decision" && state.phase !== "reveal" && state.phase !== "run_over") {
    if (state.phase === "answering" || state.phase === "explaining" || state.phase === "voting") {
      throw new GameError("Finish the current question first.");
    }
  }
  if (state.phase === "decision") throw new GameError("Contestant must Keep Going or Bank first.");
  if (state.phase === "run_over") {
    state.currentRung = -1;
    state.runPoints = 0;
    state.lastSafeHaven = 0;
  }
  if (!hostOf(state)) throw new GameError("Someone needs to claim Host.");
  contestantOf(state);
  if (!criticsReady(guessersOf(state).length)) throw new GameError("Need 1 to 8 Critics.");
  const question = pickQuestion(state, tier);
  state.roundNumber += 1;
  state.round = {
    question,
    claimedIndex: null,
    contestantCorrect: null,
    votes: {},
    revealed: false,
    climbed: null,
    caught: null,
    truthVotes: null,
  };
  state.phase = "answering";
  state.hostNote = "Contestant is answering. Critics wait.";
  touch(state);
}

export function addCustomQuestion(
  state: RoomState,
  actor: Player,
  prompt: string,
  choices: string[],
  correctIndex: number,
  tier: Tier,
): void {
  requireHost(actor);
  const cleanPrompt = prompt.trim().slice(0, 220);
  const cleanChoices = choices.map((c) => c.trim().slice(0, 80));
  if (cleanPrompt.length < 4) throw new GameError("Write a custom question.");
  if (cleanChoices.length !== 4 || cleanChoices.some((c) => c.length < 1)) {
    throw new GameError("Custom questions need 4 answers.");
  }
  if (correctIndex < 0 || correctIndex > 3) throw new GameError("Pick the correct answer.");
  const question: TriviaQuestion = {
    id: `c-${newId()}`,
    tier,
    prompt: cleanPrompt,
    choices: [cleanChoices[0]!, cleanChoices[1]!, cleanChoices[2]!, cleanChoices[3]!],
    correctIndex: correctIndex as 0 | 1 | 2 | 3,
  };
  state.customQuestions.push(question);
  if (state.phase === "lobby" || state.phase === "run_over" || state.phase === "reveal") {
    if (state.phase === "run_over") {
      state.currentRung = -1;
      state.runPoints = 0;
      state.lastSafeHaven = 0;
    }
    if (!hostOf(state)) throw new GameError("Someone needs to claim Host.");
    contestantOf(state);
    if (!criticsReady(guessersOf(state).length)) throw new GameError("Need 1 to 8 Critics.");
    state.usedQuestionIds.push(question.id);
    state.roundNumber += 1;
    state.round = {
      question,
      claimedIndex: null,
      contestantCorrect: null,
      votes: {},
      revealed: false,
      climbed: null,
      caught: null,
      truthVotes: null,
    };
    state.phase = "answering";
    state.hostNote = "Custom question is live.";
  } else {
    state.hostNote = "Custom question saved for later.";
  }
  touch(state);
}

export function submitAnswer(state: RoomState, actor: Player, choiceIndex: number): void {
  if (actor.role !== "contestant") throw new GameError("Only the Contestant answers.", 403);
  if (state.phase !== "answering" || !state.round) throw new GameError("No question is open.");
  if (choiceIndex < 0 || choiceIndex > 3) throw new GameError("Pick one of the 4 answers.");
  state.round.claimedIndex = choiceIndex;
  state.round.contestantCorrect = choiceIndex === state.round.question.correctIndex;
  state.phase = "explaining";
  state.hostNote = "Contestant is explaining out loud. Open voting when ready.";
  touch(state);
}

export function openVoting(state: RoomState, actor: Player): void {
  requireHost(actor);
  if (state.phase !== "explaining" || !state.round) throw new GameError("Wait for the Contestant to lock an answer.");
  state.phase = "voting";
  state.hostNote = "Critics are voting privately.";
  touch(state);
}

export function submitVote(state: RoomState, actor: Player, vote: Vote): void {
  if (actor.role !== "guesser") throw new GameError("Only Critics vote.", 403);
  if (state.phase !== "voting" || !state.round) throw new GameError("Voting is not open.");
  if (vote !== "truth" && vote !== "bluff") throw new GameError("Vote Truth or Bluff.");
  state.round.votes[actor.id] = vote;
  const locked = Object.keys(state.round.votes).length;
  state.hostNote = `${locked} of ${guessersOf(state).length} Critics locked in.`;
  touch(state);
}

export function reveal(state: RoomState, actor: Player): void {
  requireHost(actor);
  if (state.phase !== "voting" || !state.round) throw new GameError("Voting is not open.");
  const guessers = guessersOf(state);
  if (guessers.some((g) => !state.round!.votes[g.id])) {
    throw new GameError("Wait until every Critic locks in.");
  }
  const toldTruth = Boolean(state.round.contestantCorrect);
  const truthVotes = guessers.filter((g) => state.round!.votes[g.id] === "truth").length;
  let climbed = false;
  let caught = false;
  if (toldTruth) {
    climbed = true;
  } else if (truthVotes >= truthVotesNeeded(guessers.length)) {
    climbed = true;
  } else {
    caught = true;
  }

  for (const guesser of guessers) {
    const vote = state.round.votes[guesser.id]!;
    const accurate = toldTruth ? vote === "truth" : vote === "bluff";
    const score = state.scores[guesser.id] ?? emptyScore(guesser);
    score.callsTotal += 1;
    if (accurate) {
      score.callsCorrect += 1;
      score.guesserPoints += GUESSER_REWARD;
    }
    refreshTotals(score);
    state.scores[guesser.id] = score;
  }

  state.round.revealed = true;
  state.round.climbed = climbed;
  state.round.caught = caught;
  state.round.truthVotes = truthVotes;

  if (climbed) {
    state.currentRung += 1;
    state.runPoints = LADDER[state.currentRung]?.points ?? state.runPoints;
    state.lastSafeHaven = safeHavenForRung(state.currentRung);
    if (state.currentRung >= LADDER.length - 1) {
      awardHotSeat(state, state.runPoints);
      state.phase = "run_over";
      state.hostNote = `Top of the ladder! ${contestantOf(state).name} banked ${state.runPoints.toLocaleString("en-US")} pts.`;
    } else {
      state.phase = "decision";
      state.hostNote = "Contestant chooses Keep Going or Bank & Walk Away.";
    }
  } else {
    const consolation = safeHavenForRung(state.currentRung);
    awardHotSeat(state, consolation);
    state.runPoints = consolation;
    state.lastSafeHaven = consolation;
    state.phase = "run_over";
    state.hostNote = `Caught bluffing. Dropped to ${consolation.toLocaleString("en-US")} pts.`;
  }
  touch(state);
}

function awardHotSeat(state: RoomState, points: number): void {
  const contestant = contestantOf(state);
  const score = state.scores[contestant.id] ?? emptyScore(contestant);
  score.hotSeatPoints += points;
  refreshTotals(score);
  state.scores[contestant.id] = score;
  state.bankedThisRun = points;
}

export function keepGoing(state: RoomState, actor: Player): void {
  if (actor.role !== "contestant") throw new GameError("Only the Contestant decides.", 403);
  if (state.phase !== "decision") throw new GameError("No decision is open.");
  state.phase = "reveal";
  state.hostNote = "Contestant is keeping going. Host: start the next question.";
  touch(state);
}

export function bankAndWalk(state: RoomState, actor: Player): void {
  if (actor.role !== "contestant") throw new GameError("Only the Contestant decides.", 403);
  if (state.phase !== "decision") throw new GameError("No decision is open.");
  awardHotSeat(state, state.runPoints);
  state.phase = "run_over";
  state.hostNote = `${actor.name} banked ${state.runPoints.toLocaleString("en-US")} pts and walked away.`;
  touch(state);
}

export function rotateHotSeat(state: RoomState, actor: Player, nextContestantId?: string): void {
  requireHost(actor);
  if (!seatsOpen(state) && state.phase !== "reveal") {
    throw new GameError("Rotate after a reveal or when a run ends.");
  }
  const eligible = state.players.filter((p) => p.role !== "host");
  if (eligible.length < 2) throw new GameError("Need a Contestant and at least 1 Critic to rotate.");
  let next = nextContestantId ? eligible.find((p) => p.id === nextContestantId) : undefined;
  if (!next) {
    const current = state.players.find((p) => p.role === "contestant");
    const ranked = [...eligible].sort((a, b) => {
      const sa = state.scores[a.id];
      const sb = state.scores[b.id];
      const accA = sa && sa.callsTotal ? sa.callsCorrect / sa.callsTotal : 0;
      const accB = sb && sb.callsTotal ? sb.callsCorrect / sb.callsTotal : 0;
      if (accB !== accA) return accB - accA;
      return (sb?.guesserPoints ?? 0) - (sa?.guesserPoints ?? 0);
    });
    next = ranked.find((p) => p.id !== current?.id) ?? ranked[0];
  }
  if (!next) throw new GameError("Could not pick the next Contestant.");
  for (const player of state.players) {
    if (player.role === "host") continue;
    player.role = player.id === next.id ? "contestant" : "guesser";
  }
  const guessers = guessersOf(state);
  if (guessers.length > MAX_CRITICS) {
    for (const extra of guessers.slice(MAX_CRITICS)) extra.role = "lobby";
  }
  state.currentRung = -1;
  state.runPoints = 0;
  state.bankedThisRun = 0;
  state.lastSafeHaven = 0;
  state.round = null;
  state.phase = "lobby";
  state.hostNote = `${next.name} is next in the Hot Seat.`;
  touch(state);
}

export function publicView(state: RoomState, viewer: Player): PublicView {
  const role = viewer.role;
  const round = state.round;
  const showQuestion = Boolean(round);
  const claimedIndex = round?.claimedIndex ?? null;
  const claimedAnswer =
    claimedIndex !== null && round ? round.question.choices[claimedIndex] ?? null : null;
  const secretVisible =
    Boolean(round?.contestantCorrect !== null) &&
    (role === "contestant" || role === "host") &&
    (state.phase === "explaining" || state.phase === "voting" || state.phase === "reveal" || state.phase === "decision" || state.phase === "run_over");
  const revealed = Boolean(round?.revealed);
  const guessers = guessersOf(state);

  return {
    code: state.code,
    phase: state.phase,
    you: { id: viewer.id, name: viewer.name, role: viewer.role },
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role,
      online: now() - p.lastSeen < ONLINE_MS,
      voted: Boolean(round?.votes[p.id]),
    })),
    scores: Object.values(state.scores).sort((a, b) => b.totalPoints - a.totalPoints || a.name.localeCompare(b.name)),
    ladder: LADDER.map((rung) => ({ ...rung })),
    currentRung: state.currentRung,
    runPoints: state.runPoints,
    lastSafeHaven: state.lastSafeHaven,
    roundNumber: state.roundNumber,
    question:
      showQuestion && round
        ? { prompt: round.question.prompt, choices: [...round.question.choices], tier: round.question.tier }
        : null,
    claimedIndex: state.phase === "answering" ? null : claimedIndex,
    claimedAnswer: state.phase === "answering" ? null : claimedAnswer,
    secretResult: secretVisible ? (round?.contestantCorrect ? "right" : "wrong") : null,
    votesLocked: round ? Object.keys(round.votes).length : 0,
    guesserCount: guessers.length,
    reveal:
      revealed && round && claimedIndex !== null
        ? {
            votes: guessers.map((g) => {
              const vote = round.votes[g.id] ?? "bluff";
              const toldTruth = Boolean(round.contestantCorrect);
              return {
                playerId: g.id,
                name: g.name,
                vote,
                accurate: toldTruth ? vote === "truth" : vote === "bluff",
              };
            }),
            correctIndex: round.question.correctIndex,
            correctAnswer: round.question.choices[round.question.correctIndex] ?? "",
            claimedIndex,
            claimedAnswer: round.question.choices[claimedIndex] ?? "",
            toldTruth: Boolean(round.contestantCorrect),
            climbed: Boolean(round.climbed),
            caught: Boolean(round.caught),
            truthVotes: round.truthVotes ?? 0,
          }
        : null,
    canStart:
      state.players.some((p) => p.role === "host") &&
      state.players.some((p) => p.role === "contestant") &&
      criticsReady(guessers.length),
    unusedQuestions: allQuestions(state).filter((q) => !state.usedQuestionIds.includes(q.id)).length,
    hostNote: state.hostNote,
    seats: {
      host: state.players.filter((p) => p.role === "host").length,
      contestant: state.players.filter((p) => p.role === "contestant").length,
      guesser: guessers.length,
    },
    hostCorrectIndex: role === "host" && round ? round.question.correctIndex : null,
    hostVotes:
      role === "host" && round
        ? guessers.map((g) => ({
            playerId: g.id,
            name: g.name,
            vote: round.votes[g.id] ?? null,
          }))
        : null,
  };
}

export function stageView(state: RoomState): StageView {
  const round = state.round;
  const guessers = guessersOf(state);
  const claimedIndex = round?.claimedIndex ?? null;
  const claimedAnswer =
    claimedIndex !== null && round ? round.question.choices[claimedIndex] ?? null : null;
  const votesLocked = round ? Object.keys(round.votes).length : 0;
  const votesRevealed = Boolean(round?.revealed) || (guessers.length > 0 && votesLocked >= guessers.length);
  const revealed = Boolean(round?.revealed);
  const contestant = state.players.find((p) => p.role === "contestant");

  return {
    code: state.code,
    phase: state.phase,
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role,
      online: now() - p.lastSeen < ONLINE_MS,
      voted: Boolean(round?.votes[p.id]),
    })),
    scores: Object.values(state.scores).sort((a, b) => b.totalPoints - a.totalPoints || a.name.localeCompare(b.name)),
    ladder: LADDER.map((rung) => ({ ...rung })),
    currentRung: state.currentRung,
    runPoints: state.runPoints,
    lastSafeHaven: state.lastSafeHaven,
    roundNumber: state.roundNumber,
    question: round
      ? { prompt: round.question.prompt, choices: [...round.question.choices], tier: round.question.tier }
      : null,
    claimedIndex: state.phase === "answering" ? null : claimedIndex,
    claimedAnswer: state.phase === "answering" ? null : claimedAnswer,
    criticCards: guessers.map((g) => ({
      playerId: g.id,
      name: g.name,
      locked: Boolean(round?.votes[g.id]),
      vote: votesRevealed ? (round?.votes[g.id] ?? null) : null,
    })),
    votesLocked,
    votesRevealed,
    reveal:
      revealed && round && claimedIndex !== null
        ? {
            votes: guessers.map((g) => {
              const vote = round.votes[g.id] ?? "bluff";
              const toldTruth = Boolean(round.contestantCorrect);
              return {
                playerId: g.id,
                name: g.name,
                vote,
                accurate: toldTruth ? vote === "truth" : vote === "bluff",
              };
            }),
            correctIndex: round.question.correctIndex,
            correctAnswer: round.question.choices[round.question.correctIndex] ?? "",
            claimedIndex,
            claimedAnswer: round.question.choices[claimedIndex] ?? "",
            toldTruth: Boolean(round.contestantCorrect),
            climbed: Boolean(round.climbed),
            caught: Boolean(round.caught),
            truthVotes: round.truthVotes ?? 0,
          }
        : null,
    canStart:
      state.players.some((p) => p.role === "host") &&
      state.players.some((p) => p.role === "contestant") &&
      criticsReady(guessers.length),
    seats: {
      host: state.players.filter((p) => p.role === "host").length,
      contestant: state.players.filter((p) => p.role === "contestant").length,
      guesser: guessers.length,
    },
    hostNote: state.hostNote,
    contestantName: contestant?.name ?? null,
  };
}

export function leaderboardRows(state: RoomState): ScoreRow[] {
  return Object.values(state.scores);
}
