import {
  addCustomQuestion,
  bankAndWalk,
  claimRole,
  findPlayer,
  keepGoing,
  openVoting,
  publicView,
  reveal,
  rotateHotSeat,
  setRole,
  startGame,
  startQuestion,
  submitAnswer,
  submitVote,
} from "@/lib/game";
import { mutate } from "@/lib/rooms";
import { errorResponse, json, readBody } from "@/lib/http";
import { GameError } from "@/lib/game";
import { normalizeCode } from "@/lib/crypto";
import type { Role, Tier, Vote } from "@/lib/types";

export const dynamic = "force-dynamic";

type ActionBody = {
  playerId?: string;
  token?: string;
  type?: string;
  targetId?: string;
  role?: Role;
  tier?: Tier;
  choiceIndex?: number;
  vote?: Vote;
  nextContestantId?: string;
  prompt?: string;
  choices?: string[];
  correctIndex?: number;
};

export async function POST(request: Request, context: { params: Promise<{ code: string }> }) {
  try {
    const { code: raw } = await context.params;
    const code = normalizeCode(raw);
    const body = await readBody<ActionBody>(request);
    if (!body.playerId || !body.token) throw new GameError("Missing player session.", 401);

    const view = await mutate(code, (state) => {
      const actor = findPlayer(state, body.playerId!, body.token!);
      switch (body.type) {
        case "claimRole":
          claimRole(state, actor, body.role ?? "lobby");
          break;
        case "setRole":
          setRole(state, actor, body.targetId ?? "", body.role ?? "lobby");
          break;
        case "startGame":
          startGame(state, actor);
          break;
        case "startQuestion":
          startQuestion(state, actor, body.tier);
          break;
        case "customQuestion":
          addCustomQuestion(
            state,
            actor,
            body.prompt ?? "",
            body.choices ?? [],
            body.correctIndex ?? -1,
            body.tier ?? "medium",
          );
          break;
        case "submitAnswer":
          submitAnswer(state, actor, body.choiceIndex ?? -1);
          break;
        case "openVoting":
          openVoting(state, actor);
          break;
        case "submitVote":
          submitVote(state, actor, body.vote ?? "bluff");
          break;
        case "reveal":
          reveal(state, actor);
          break;
        case "keepGoing":
          keepGoing(state, actor);
          break;
        case "bank":
          bankAndWalk(state, actor);
          break;
        case "rotate":
          rotateHotSeat(state, actor, body.nextContestantId);
          break;
        default:
          throw new GameError("Unknown action.");
      }
      return publicView(state, actor);
    });

    return json(view);
  } catch (error) {
    return errorResponse(error);
  }
}
