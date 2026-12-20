// Pure playoff-bracket logic (only imports pure helpers) so it can be tested with `node --test`.
import { ordinal } from "./format.ts";

export type BracketFrom = { w?: number; l?: number };

/** One game in Sleeper's winners_bracket or losers_bracket. */
export type BracketMatch = {
  m: number; // match id
  r: number; // round, 1-based
  t1: number | null; // roster ids, null until known
  t2: number | null;
  w: number | null; // set once decided (see note on losers bracket below)
  l: number | null;
  p?: number; // placement game: decides places p and p+1 (counted from the top in winners, from the bottom in losers)
  t1_from?: BracketFrom;
  t2_from?: BracketFrom;
};

// In Sleeper's losers bracket ("toilet bowl") the team marked `w` is the one that SCORED LESS and moves on toward
// last place. Verified against the completed 2025 bracket: roster 9 scored 120.5 vs 124.74 and was marked w.
export type Kind = "winners" | "losers";

export const roundWeek = (r: number, playoffWeekStart: number) => playoffWeekStart + r - 1;

/** Overall finishing places decided by a placement game, for the teams Sleeper marks w and l. */
export function placements(kind: Kind, match: BracketMatch, teams: number) {
  if (!match.p) return undefined;
  return kind === "winners"
    ? { w: match.p, l: match.p + 1 }
    : { w: teams + 1 - match.p, l: teams - match.p };
}

export function matchLabel(kind: Kind, match: BracketMatch, maxRound: number, teams: number) {
  if (match.p) {
    if (kind === "winners") return match.p === 1 ? "Championship" : `${ordinal(match.p)} place game`;
    return match.p === 1 ? "Last-place game" : `${ordinal(teams - match.p)} place game`;
  }
  if (kind === "losers") return `Toilet Bowl round ${match.r}`;
  return match.r === maxRound - 1 ? "Semifinals" : `Round ${match.r}`;
}

/** Describes a slot that isn't filled yet, e.g. "Winner of Kraft Macaroni vs Ben's Johnson". */
export function fromLabel(kind: Kind, from: BracketFrom, bracket: BracketMatch[], name: (rosterId: number) => string): string {
  const src = bracket.find((x) => x.m === (from.w ?? from.l));
  if (!src) return "TBD";
  const sleeperW = from.w != null;
  // Winners bracket: w won the game. Losers bracket: w lost it.
  const who = (kind === "winners" ? sleeperW : !sleeperW) ? "Winner" : "Loser";
  if (src.t1 != null && src.t2 != null) return `${who} of ${name(src.t1)} vs ${name(src.t2)}`;
  // A game that is itself still waiting on a result: name it by the team already in it, not by nesting labels.
  const known = src.t1 ?? src.t2;
  const last = Math.max(...bracket.map((x) => x.r));
  const game = kind === "winners" && src.r === last - 1 ? "semifinal" : `round ${src.r} game`;
  return known != null ? `${who} of the ${name(known)} ${game}` : `${who} of a ${game}`;
}

export type PathState =
  | { state: "playing"; kind: Kind; match: BracketMatch; week: number }
  | { state: "waiting"; kind: Kind; match: BracketMatch; week: number }
  | { state: "done"; kind: Kind; match: BracketMatch; place: number };

type Brackets = { winners: BracketMatch[]; losers: BracketMatch[] };

/** Where a team stands in the playoffs this week, or null if it isn't in either bracket. */
export function teamPath(rosterId: number, b: Brackets, currentWeek: number, playoffWeekStart: number, teams: number): PathState | null {
  const all = (["winners", "losers"] as const).flatMap((kind) =>
    b[kind].map((match) => ({ kind, match, week: roundWeek(match.r, playoffWeekStart) }))
  );
  const mine = all.filter((x) => x.match.t1 === rosterId || x.match.t2 === rosterId);
  if (!mine.length) return null;

  const open = mine.filter((x) => x.match.w == null).sort((a, b) => a.week - b.week);
  const now = open.find((x) => x.week <= currentWeek);
  if (now) return { state: "playing", ...now };
  if (open.length) return { state: "waiting", ...open[0] };

  // Everything this team appears in is decided. Sleeper may not have copied it into its next game yet, so follow t*_from.
  const last = mine.sort((a, b) => b.match.r - a.match.r)[0];
  const key = last.match.w === rosterId ? "w" : "l";
  const next = all.find(
    (x) => x.kind === last.kind && (x.match.t1_from?.[key] === last.match.m || x.match.t2_from?.[key] === last.match.m)
  );
  if (next && next.match.w == null) return { state: next.week <= currentWeek ? "playing" : "waiting", ...next };

  const place = placements(last.kind, last.match, teams)?.[key];
  return place ? { state: "done", kind: last.kind, match: last.match, place } : null;
}

/** The game a team plays next if it moves on from `match` (winning in the winners bracket, losing in the losers bracket). */
export function nextIfAdvance(match: BracketMatch, bracket: BracketMatch[]) {
  return bracket.find((x) => x.t1_from?.w === match.m || x.t2_from?.w === match.m);
}

export type TreeNode = { match: BracketMatch; col: number; y: number; feeds: number[] }; // y: centre, in leaf rows

/**
 * Lays a bracket out as a tree: the p=1 game on the right, each game centred between the games that feed it
 * (a bye side has no feeder, so a game with one feeder sits level with it), leaves stacked one per row.
 * Placement games other than p=1 aren't part of the tree; they come back in `side`.
 */
export function bracketTree(bracket: BracketMatch[]) {
  const byId = new Map(bracket.map((m) => [m.m, m]));
  const root = bracket.find((m) => m.p === 1) ?? [...bracket].sort((a, b) => b.r - a.r)[0];
  const nodes: TreeNode[] = [];
  let rows = 0;
  const last = root?.r ?? 0;
  const place = (m: BracketMatch): number => {
    const feeds = [m.t1_from?.w, m.t2_from?.w].map((id) => (id != null ? byId.get(id) : undefined)).filter((x): x is BracketMatch => !!x);
    const ys = feeds.map(place);
    const y = ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : rows++ + 0.5;
    nodes.push({ match: m, col: m.r - 1, y, feeds: feeds.map((f) => f.m) });
    return y;
  };
  if (root) place(root);
  const inTree = new Set(nodes.map((n) => n.match.m));
  return { nodes, rows: Math.max(1, rows), cols: last, side: bracket.filter((m) => !inTree.has(m.m)).sort((a, b) => (a.p ?? 99) - (b.p ?? 99)) };
}
