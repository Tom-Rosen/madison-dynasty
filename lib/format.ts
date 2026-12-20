// Pure formatting helpers (no imports) shared by UI code and node tests.

/** Fantasy positions this league rosters, in display order. */
export const POSITIONS = ["QB", "RB", "WR", "TE", "K", "DEF"];

export const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

/** A record like "9–5", or "9–5–1" with ties. */
export const wl = (r: { w: number; l: number; t: number }) => `${r.w}–${r.l}${r.t ? `–${r.t}` : ""}`;

/** Picks from `xs` by hashing `seed`, so the same seed (a trade, a season, a manager) always gets the same line. */
export const seeded = <T,>(xs: T[], seed: string) => xs[[...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % xs.length];

/** Round.pick label like "3.06", counting picks within the round. */
export const pickLabel = (round: number, pickNo: number, perRound: number) => `${round}.${String(((pickNo - 1) % perRound) + 1).padStart(2, "0")}`;

/** A team name for use mid-sentence: drops trailing punctuation so "Cost me everything." doesn't end the sentence early. */
export const inSentence = (name: string) => name.replace(/[.!?]+$/, "");

export const fmtPts = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Margins under a point get hundredths, so a 0.04-point game doesn't read as a tie. */
export const fmtMargin = (n: number) => (n < 1 ? n.toFixed(2) : fmtPts(n));

/** "+12.4" or "−3.0" (true minus sign); pass fmtMargin for hundredths on small gaps. */
export const fmtSigned = (n: number, fmt: (n: number) => string = fmtPts) => `${n >= 0 ? "+" : "−"}${fmt(Math.abs(n))}`;
