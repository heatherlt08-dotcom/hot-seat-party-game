import { createHash, randomBytes, randomUUID } from "node:crypto";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";

export function newId(): string {
  return randomUUID();
}

export function newToken(): string {
  return randomBytes(24).toString("hex");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newRoomCode(): string {
  const bytes = randomBytes(4);
  let code = "";
  for (let i = 0; i < 4; i += 1) {
    code += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length];
  }
  return code;
}

export function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
}

export function cleanName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").slice(0, 18);
}
