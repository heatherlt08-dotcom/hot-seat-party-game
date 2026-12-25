import { enterRoom } from "@/lib/rooms";
import { errorResponse, json, readBody } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await readBody<{
      code?: string;
      name?: string;
      playerId?: string;
      token?: string;
    }>(request);
    const joined = await enterRoom(body.code ?? "", body.name ?? "", {
      playerId: body.playerId ?? "",
      token: body.token ?? "",
    });
    return json(joined);
  } catch (error) {
    return errorResponse(error);
  }
}
