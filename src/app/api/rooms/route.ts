import { createRoom, createScreenRoom } from "@/lib/rooms";
import { errorResponse, json, readBody } from "@/lib/http";
import { GameError } from "@/lib/game";
import { cleanName } from "@/lib/crypto";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await readBody<{ name?: string; screen?: boolean }>(request);
    if (body.screen) {
      const created = await createScreenRoom();
      return json(created);
    }
    const name = cleanName(body.name ?? "");
    if (!name) throw new GameError("Enter your name to create a room.");
    const created = await createRoom(name);
    return json(created);
  } catch (error) {
    return errorResponse(error);
  }
}
