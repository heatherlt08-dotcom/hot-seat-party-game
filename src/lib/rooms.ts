import { sql } from "./db";
import { GameError, createEmptyRoomState, createRoomState, findPlayer, joinRoom, leaderboardRows, publicView, stageView } from "./game";
import { newRoomCode, normalizeCode } from "./crypto";
import type { PublicView, RoomState, ScoreRow, StageView } from "./types";

type RoomRow = { code: string; state: RoomState; updated_at: string };

async function loadRoom(code: string): Promise<RoomState> {
  const rows = await sql<RoomRow>("select code, state, updated_at from rooms where code = $1", [code]);
  const row = rows[0];
  if (!row) throw new GameError("Room not found. Check the 4-letter code.", 404);
  return typeof row.state === "string" ? (JSON.parse(row.state) as RoomState) : row.state;
}

async function saveRoom(state: RoomState, previousUpdatedAt: number): Promise<void> {
  const rows = await sql<{ code: string }>(
    "update rooms set state = $1::jsonb, updated_at = now() where code = $2 and (state->>'updatedAt')::bigint = $3 returning code",
    [JSON.stringify(state), state.code, previousUpdatedAt],
  );
  if (rows.length === 0) {
    throw new GameError("Room updated at the same time. Try again.", 409);
  }
  await persistLeaderboard(state);
}

async function persistLeaderboard(state: RoomState): Promise<void> {
  for (const row of leaderboardRows(state)) {
    const id = `${state.code}:${row.playerId}`;
    await sql(
      `insert into leaderboard (id, room_code, player_name, hot_seat_points, guesser_points, total_points, calls_correct, calls_total, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, now())
       on conflict (id) do update set
         player_name = excluded.player_name,
         hot_seat_points = excluded.hot_seat_points,
         guesser_points = excluded.guesser_points,
         total_points = excluded.total_points,
         calls_correct = excluded.calls_correct,
         calls_total = excluded.calls_total,
         updated_at = now()`,
      [id, state.code, row.name, row.hotSeatPoints, row.guesserPoints, row.totalPoints, row.callsCorrect, row.callsTotal],
    );
  }
}

export async function createScreenRoom(): Promise<{ code: string; view: StageView }> {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const code = newRoomCode();
    const state = createEmptyRoomState(code);
    try {
      await sql("insert into rooms (code, state) values ($1, $2::jsonb)", [code, JSON.stringify(state)]);
      return { code, view: stageView(state) };
    } catch {
      continue;
    }
  }
  throw new GameError("Could not create a room. Try again.", 500);
}

export async function createRoom(hostName: string): Promise<{ code: string; playerId: string; token: string; view: PublicView }> {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const code = newRoomCode();
    const { state, playerId, token } = createRoomState(code, hostName);
    try {
      await sql("insert into rooms (code, state) values ($1, $2::jsonb)", [code, JSON.stringify(state)]);
      await persistLeaderboard(state);
      const host = state.players[0]!;
      return { code, playerId, token, view: publicView(state, host) };
    } catch {
      continue;
    }
  }
  throw new GameError("Could not create a room. Try again.", 500);
}

export async function enterRoom(
  rawCode: string,
  name: string,
  existing?: { playerId: string; token: string },
): Promise<{ code: string; playerId: string; token: string; view: PublicView }> {
  const code = normalizeCode(rawCode);
  if (code.length !== 4) throw new GameError("Enter a 4-letter room code.");
  return mutate(code, (state) => {
    const joined = joinRoom(state, name, existing);
    const player = findPlayer(state, joined.playerId, joined.token);
    return { code, playerId: joined.playerId, token: joined.token, view: publicView(state, player) };
  });
}

export async function readStageView(rawCode: string): Promise<StageView> {
  const code = normalizeCode(rawCode);
  if (code.length !== 4) throw new GameError("Enter a 4-letter room code.");
  const state = await loadRoom(code);
  return stageView(state);
}

export async function readView(rawCode: string, playerId: string, token: string): Promise<PublicView> {
  const code = normalizeCode(rawCode);
  return mutate(code, (state) => {
    const player = findPlayer(state, playerId, token);
    return publicView(state, player);
  });
}

export async function mutate<T>(code: string, fn: (state: RoomState) => T): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const state = await loadRoom(code);
    const previous = state.updatedAt;
    try {
      const result = fn(state);
      await saveRoom(state, previous);
      return result;
    } catch (error) {
      lastError = error;
      if (error instanceof GameError && error.status === 409) continue;
      throw error;
    }
  }
  throw lastError instanceof Error ? lastError : new GameError("Could not update the room.", 500);
}

export async function roomLeaderboard(rawCode: string): Promise<ScoreRow[]> {
  const code = normalizeCode(rawCode);
  const rows = await sql<{
    player_name: string;
    hot_seat_points: number;
    guesser_points: number;
    total_points: number;
    calls_correct: number;
    calls_total: number;
    id: string;
  }>(
    "select id, player_name, hot_seat_points, guesser_points, total_points, calls_correct, calls_total from leaderboard where room_code = $1 order by total_points desc, player_name asc",
    [code],
  );
  return rows.map((row) => ({
    playerId: row.id.split(":")[1] ?? row.id,
    name: row.player_name,
    hotSeatPoints: row.hot_seat_points,
    guesserPoints: row.guesser_points,
    totalPoints: row.total_points,
    callsCorrect: row.calls_correct,
    callsTotal: row.calls_total,
  }));
}
