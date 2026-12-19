// Pure formatting helpers (no imports) shared by UI code and node tests.

/** Fantasy positions this league rosters, in display order. */
export const POSITIONS = ["QB", "RB", "WR", "TE", "K", "DEF"];

export const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

/** Round.pick label like "3.06", counting picks within the round. */
export const pickLabel = (round: number, pickNo: number, perRound: number) => `${round}.${String(((pickNo - 1) % perRound) + 1).padStart(2, "0")}`;
