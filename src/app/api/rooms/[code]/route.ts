import { readStageView, readView } from "@/lib/rooms";
import { errorResponse, json } from "@/lib/http";
import { GameError } from "@/lib/game";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await context.params;
    const url = new URL(request.url);
    if (url.searchParams.get("screen") === "1") {
      const view = await readStageView(code);
      return json(view);
    }
    const playerId = url.searchParams.get("playerId") ?? "";
    const token = url.searchParams.get("token") ?? "";
    if (!playerId || !token) throw new GameError("Missing player session.", 401);
    const view = await readView(code, playerId, token);
    return json(view);
  } catch (error) {
    return errorResponse(error);
  }
}
