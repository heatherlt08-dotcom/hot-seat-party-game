import { readStageView } from "@/lib/rooms";
import { errorResponse, json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await context.params;
    const view = await readStageView(code);
    return json(view);
  } catch (error) {
    return errorResponse(error);
  }
}
