// Pure grading for trades and waiver/free-agent pickups (no React, no fetch), so it runs under `node --test`.
// Everything is measured in fantasy points actually scored this season, read from the weekly matchups.
import type { DraftPick, Matchup, Transaction } from "./sleeper";

/** One rostered week of one player: whose roster he was on, what he scored, and whether he started. */
type Stint = { week: number; rid: number; pts: number; started: boolean };
export type Ledger = Map<string, Stint[]>;

export function ledger(weeks: Map<number, Matchup[]>): Ledger {
  const out: Ledger = new Map();
  for (const [week, list] of weeks)
    for (const m of list) {
      const started = new Set(m.starters ?? []);
      for (const id of m.players ?? [])
        out.set(id, [...(out.get(id) ?? []), { week, rid: m.roster_id, pts: m.players_points?.[id] ?? 0, started: started.has(id) }]);
    }
  return out;
}

/** Points a player scored on one team from a week on: all rostered points, the part that was in the lineup, and starts. */
export function onTeam(led: Ledger, id: string, rid: number, from: number) {
  let pts = 0, started = 0, starts = 0;
  for (const s of led.get(id) ?? [])
    if (s.week >= from && s.rid === rid) {
      pts += s.pts;
      if (s.started) (started += s.pts), starts++;
    }
  return { pts, started, starts };
}

/**
 * What an unused pick of each round is worth: this draft's rookies sorted by points scored so far, averaged
 * one round's worth at a time (the best ten for a 1st). Stays in round order even when 2nds outscore 1sts.
 */
export function pickValues(picks: DraftPick[], led: Ledger, perRound: number) {
  const pts = picks.map((p) => (led.get(p.player_id) ?? []).reduce((s, x) => s + x.pts, 0)).sort((a, b) => b - a);
  const rounds = Math.ceil(pts.length / perRound);
  return Array.from({ length: rounds }, (_, r) => {
    const block = pts.slice(r * perRound, (r + 1) * perRound);
    return block.reduce((s, x) => s + x, 0) / block.length;
  });
}

export type Tier = { grade: string; label: string; emoji: string; tone: "win" | "even" | "loss" };

// Trade tiers by "value ratio": what a side got divided by the average side's haul (1 = even; in a 2-team deal 1.6 ≈ an 80/20 split).
const TRADE_TIERS: [number, Tier][] = [
  [1.6, { grade: "A+", label: "Highway robbery", emoji: "🚨", tone: "win" }],
  [1.3, { grade: "A", label: "Steal", emoji: "🥷", tone: "win" }],
  [1.12, { grade: "B+", label: "Won it", emoji: "✅", tone: "win" }],
  [0.88, { grade: "B", label: "Fair deal", emoji: "🤝", tone: "even" }],
  [0.7, { grade: "C", label: "Slight L", emoji: "😬", tone: "loss" }],
  [0.4, { grade: "D", label: "Got took", emoji: "🫠", tone: "loss" }],
  [-Infinity, { grade: "F", label: "Fleeced", emoji: "🐑", tone: "loss" }],
];
/** Under this many combined points nobody has done enough to judge the deal. */
export const TRADE_MIN_PTS = 40;

export type Asset =
  | { kind: "player"; id: string; pts: number; starts: number }
  | { kind: "pick"; season: string; round: number; from: number; pts: number; player?: string; estimate: boolean }
  | { kind: "faab"; amount: number; pts: 0 };
export type TradeSide = { rid: number; pts: number; assets: Asset[]; ratio: number; tier: Tier | null };
export type TradeGrade = { sides: TradeSide[]; winner?: TradeSide; loser?: TradeSide; key: TierKey };

type DraftInfo = { season: string; picks: DraftPick[]; slotToRoster: Record<string, number> | null; values: number[] };

/**
 * Grades both sides of a trade by the points each received has scored since. Players count only while on
 * the receiving team, so a flipped player's later points belong to the next trade. A pick already used counts
 * the drafted player's points for the team that drafted him; a future pick counts what that round is worth (pickValues).
 */
export function gradeTrade(t: Transaction, led: Ledger, draft?: DraftInfo): TradeGrade {
  const sides = t.roster_ids.map((rid) => {
    const assets: Asset[] = [];
    for (const [id, to] of Object.entries(t.adds ?? {})) {
      if (to !== rid) continue;
      const { pts, starts } = onTeam(led, id, rid, t.leg);
      assets.push({ kind: "player", id, pts, starts });
    }
    const picks = t.draft_picks.filter((p) => p.owner_id === rid).sort((a, b) => a.season.localeCompare(b.season) || a.round - b.round);
    for (const p of picks) {
      const slot = Object.entries(draft?.slotToRoster ?? {}).find(([, r]) => r === p.roster_id)?.[0];
      const used = draft && p.season === draft.season ? draft.picks.find((d) => d.round === p.round && String(d.draft_slot) === slot) : undefined;
      if (used) assets.push({ kind: "pick", season: p.season, round: p.round, from: p.roster_id, pts: onTeam(led, used.player_id, used.roster_id, 1).pts, player: used.player_id, estimate: false });
      else assets.push({ kind: "pick", season: p.season, round: p.round, from: p.roster_id, pts: draft?.values[p.round - 1] ?? 0, estimate: true });
    }
    const faab = t.waiver_budget.filter((w) => w.receiver === rid).reduce((s, w) => s + w.amount, 0);
    if (faab) assets.push({ kind: "faab", amount: faab, pts: 0 });
    return { rid, assets, pts: assets.reduce((s, a) => s + a.pts, 0) };
  });
  const total = sides.reduce((s, x) => s + x.pts, 0);
  const avg = total / (sides.length || 1);
  const graded: TradeSide[] = sides.map((s) => {
    const ratio = avg ? s.pts / avg : 1;
    return { ...s, ratio, tier: total < TRADE_MIN_PTS ? null : TRADE_TIERS.find(([min]) => ratio >= min)![1] };
  });
  if (total < TRADE_MIN_PTS) return { sides: graded, key: "early" };
  const byRatio = [...graded].sort((a, b) => b.ratio - a.ratio);
  const top = byRatio[0].tier!;
  const key: TierKey = top.grade === "A+" ? "robbery" : top.grade === "A" ? "steal" : top.grade === "B+" ? "edge" : "fair";
  return { sides: graded, key, winner: key === "fair" ? undefined : byRatio[0], loser: key === "fair" ? undefined : byRatio[byRatio.length - 1] };
}

type TierKey = "robbery" | "steal" | "edge" | "fair" | "early";
const LINES: Record<TierKey, string[]> = {
  robbery: [
    "{W} walked in with a crowbar and left with the good stuff. {L} is still filing the police report.",
    "Somebody check on {L}. {W} took everything but the copper wiring.",
    "This wasn’t a trade, it was a mugging with paperwork. Advantage {W}.",
    "{W} should be legally required to send {L} a fruit basket.",
  ],
  steal: [
    "{W} got the better end and knows it. {L} might want to stop answering trade offers for a while.",
    "Clean pickpocket job by {W}. {L} barely felt it.",
    "{W} won this one comfortably. {L}, the receipts are below.",
    "{L} blinked first and {W} cashed in.",
  ],
  edge: [
    "{W} nudged ahead on this one. Not a crime, just a slightly better haggle.",
    "Close, but {W} squeezed a little extra juice out of it.",
    "{W} by a nose. {L} can still call it fair at the bar.",
  ],
  fair: [
    "A genuinely fair trade. Nobody got fleeced, which in this league is basically a miracle.",
    "Both sides got what they paid for. Boring, honest and deeply suspicious.",
    "Dead even. Shake hands and go back to plotting against each other.",
  ],
  early: [
    "Not enough football since this one to judge it. Check back in a few weeks.",
    "The jury is still out, mostly because nobody involved has done anything yet.",
  ],
};

/** A one-liner for the trade, picked from its tier by transaction ID so it doesn't change between visits. */
export function tradeLine(g: TradeGrade, id: string, name: (rid: number) => string) {
  const list = LINES[g.key];
  const hash = [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  return list[hash % list.length].replaceAll("{W}", g.winner ? name(g.winner.rid) : "").replaceAll("{L}", g.loser ? name(g.loser.rid) : "");
}

// Pickup tiers by points the player has put in that team's starting lineup since the move.
const PICKUP_TIERS: [number, Tier][] = [
  [100, { grade: "A+", label: "League winner", emoji: "🏆", tone: "win" }],
  [50, { grade: "A", label: "Waiver gem", emoji: "💎", tone: "win" }],
  [25, { grade: "B", label: "Solid add", emoji: "👍", tone: "win" }],
  [10, { grade: "C", label: "Spot starter", emoji: "🩹", tone: "even" }],
  [-Infinity, { grade: "D", label: "Cameo", emoji: "🎬", tone: "loss" }], // started, but barely helped (or a defense went negative)
];
const STASHED: Tier = { grade: "", label: "Stashed", emoji: "📦", tone: "even" };
const FRESH: Tier = { grade: "", label: "Fresh off the wire", emoji: "🆕", tone: "even" };
const CHURN: Tier = { grade: "F", label: "Churn", emoji: "🌀", tone: "loss" };
/** A dropped player has to score this much for someone else before the drop counts as a regret. */
export const REGRET_PTS = 40;

/**
 * Grades a waiver or free-agent move by the lineup points the added player has given that team. A player who
 * never started is "stashed" while still rostered and "churn" once gone. Drops that went on to score for another
 * team are listed as regrets.
 */
export function gradePickup(t: Transaction, led: Ledger, lastWeek: number, rosters: Map<number, string[]>) {
  const rid = t.roster_ids[0];
  const adds = Object.keys(t.adds ?? {}).map((id) => ({ id, ...onTeam(led, id, rid, t.leg) }));
  const started = adds.reduce((s, a) => s + a.started, 0);
  const starts = adds.reduce((s, a) => s + a.starts, 0);
  const kept = adds.some((a) => rosters.get(rid)?.includes(a.id));
  const tier = !adds.length
    ? null
    : t.leg > lastWeek
      ? FRESH
      : starts > 0
        ? PICKUP_TIERS.find(([min]) => started >= min)![1]
        : kept
          ? STASHED
          : CHURN;
  const regrets = Object.keys(t.drops ?? {}).flatMap((id) => {
    const since = (led.get(id) ?? []).filter((s) => s.week >= t.leg && s.rid !== rid);
    const pts = since.reduce((s, x) => s + x.pts, 0);
    return pts >= REGRET_PTS ? [{ id, pts, rid: since[since.length - 1].rid }] : [];
  });
  return { rid, started, starts, tier, regrets };
}
