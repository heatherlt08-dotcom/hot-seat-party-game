export const LADDER = [
  { points: 100, safeHaven: false, label: "100" },
  { points: 250, safeHaven: false, label: "250" },
  { points: 500, safeHaven: false, label: "500" },
  { points: 1000, safeHaven: true, label: "1,000" },
  { points: 2500, safeHaven: false, label: "2,500" },
  { points: 5000, safeHaven: false, label: "5,000" },
  { points: 10000, safeHaven: true, label: "10,000" },
  { points: 25000, safeHaven: false, label: "25,000" },
  { points: 50000, safeHaven: false, label: "50,000" },
  { points: 100000, safeHaven: false, label: "100,000" },
] as const;

export const GUESSER_REWARD = 500;

export function formatPoints(n: number): string {
  return `${n.toLocaleString("en-US")} pts`;
}

export function safeHavenForRung(completedRungIndex: number): number {
  if (completedRungIndex >= 6) return 10000;
  if (completedRungIndex >= 3) return 1000;
  return 0;
}

export function suggestedTier(nextRungIndex: number): "easy" | "medium" | "hard" | "wildcard" {
  if (nextRungIndex <= 2) return "easy";
  if (nextRungIndex <= 5) return "medium";
  if (nextRungIndex <= 7) return "hard";
  return "wildcard";
}
