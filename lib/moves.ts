// Pure grading for trades and waiver/free-agent pickups (no React, no fetch), so it runs under `node --test`.
// Points actually scored this season come from the weekly matchups; dynasty value adds what a player should
// score over the next few seasons, from his scoring rate, age and NFL situation (outlook).
import type { DraftPick, Matchup, Players, Transaction } from "./sleeper";
import { seeded } from "./format.ts";
import { gradeDraft, optimalPoints, playerPoints, type SeasonInput } from "./stats.ts";

/**
 * One rostered week of one player: whose roster he was on, what he scored, whether he started, and his lineup
 * lift: how much his team's best possible lineup that week drops without him (0 for a backup who wouldn't
 * have started; for a starter, his score minus what the next man up would have scored).
 */
type Stint = { week: number; rid: number; pts: number; started: boolean; lift: number };
export type Ledger = Map<string, Stint[]>;

/** Without `lineup` (slots and positions), lift falls back to raw points. */
export function ledger(weeks: Map<number, Matchup[]>, lineup?: { slots: string[]; players: Players }): Ledger {
  const out: Ledger = new Map();
  for (const [week, list] of weeks)
    for (const m of list) {
      const started = new Set(m.starters ?? []);
      // shortcut: taxi and IR players count as startable, since Sleeper only tells us who is on taxi/IR today, not in past weeks
      const pool = (m.players ?? []).map((id) => ({ id, pos: lineup?.players[id]?.p ?? "?", pts: m.players_points?.[id] ?? 0 }));
      const best = lineup ? optimalPoints(lineup.slots, pool) : 0;
      for (const p of pool) {
        const lift = lineup ? best - optimalPoints(lineup.slots, pool.filter((x) => x !== p)) : p.pts;
        out.set(p.id, [...(out.get(p.id) ?? []), { week, rid: m.roster_id, pts: p.pts, started: started.has(p.id), lift }]);
      }
    }
  return out;
}

/** A player on one team from a week on: all rostered points, the part that was in the lineup, starts, and lineup lift. */
export function onTeam(led: Ledger, id: string, rid: number, from: number) {
  let pts = 0, started = 0, starts = 0, lift = 0;
  for (const s of led.get(id) ?? [])
    if (s.week >= from && s.rid === rid) {
      pts += s.pts;
      lift += s.lift;
      if (s.started) (started += s.pts), starts++;
    }
  return { pts, started, starts, lift };
}

/**
 * Points per game played (weeks he scored anything) for every player on a roster this season. Players with
 * fewer than four such games also count last season, so early-season and offseason trades still have a rate.
 */
export function form(current: Map<number, Matchup[]>, previous?: Map<number, Matchup[]>) {
  const games = (weeks?: Map<number, Matchup[]>) => {
    const out = new Map<string, number[]>();
    for (const list of weeks?.values() ?? [])
      for (const m of list) for (const [id, p] of Object.entries(m.players_points ?? {})) if (p) out.set(id, [...(out.get(id) ?? []), p]);
    return out;
  };
  const now = games(current), before = games(previous);
  return new Map(
    [...new Set([...now.keys(), ...before.keys()])].map((id) => {
      const g = now.get(id) ?? [];
      const all = g.length >= 4 ? g : [...g, ...(before.get(id) ?? [])];
      return [id, all.reduce((a, b) => a + b, 0) / all.length];
    })
  );
}
export type Form = Map<string, number>;

// Age curves: full value through `peak`, fading to nothing by `done`. Superflex keeps QBs useful late.
const CURVE: Record<string, [peak: number, done: number]> = { QB: [32, 40], RB: [26, 32], WR: [28, 34], TE: [29, 35], K: [35, 42], DEF: [99, 100] };
// Points per game a team can get off waivers at each position (half PPR, 10-team superflex), so only the edge over that counts.
// shortcut: fixed numbers, derive from the league's own scoring if grades look off
const REPLACEMENT: Record<string, number> = { QB: 14, RB: 7, WR: 7, TE: 5, K: 8, DEF: 6 };
// Rookie-year numbers undersell what most early picks become, so this year's class is assumed to be at least this
// far over waiver level (points per game) by draft round: a 1st becomes a solid starter. Their own numbers win if better.
// shortcut: fixed by round, could learn it from past drafts once the league has a few classes with second-year data
const ROOKIE_EDGE = [5, 2.5, 1.5];
const HORIZON = 3; // seasons looked ahead
const FADE = 0.8; // each later season counts this much of the one before (uncertainty)
const GAMES = 14;

export const ageFactor = (pos: string, age: number) => {
  const [peak, done] = CURVE[pos] ?? CURVE.WR;
  return age <= peak ? 1 : Math.max(0, (done - age) / (done - peak));
};

/** Multiplier for a player's NFL situation: no team, hurt now, or buried on the depth chart. */
export function situation(p: Players[string]) {
  if (!p.t) return 0.2; // free agent or retired
  let f = 1;
  if (p.i && /^(IR|Out|PUP|Sus|NA)/.test(p.i)) f *= 0.85;
  if (p.d && p.d > (p.p === "WR" ? 3 : 1)) f *= 0.75; // WR depth charts list three starters
  return f;
}

/**
 * Dynasty outlook in fantasy points: his edge over a waiver-wire player at his position (stars weighted up), for a season of games,
 * each later season counting `fade` of the one before (lower for contenders, see tilt),
 * over the next HORIZON seasons as he ages, scaled by his situation. Young players keep a small floor for upside;
 * this year's rookies keep a bigger one by the round the league drafted them in (rookieRound).
 */
export function outlook(id: string, players: Players, rate: Form, fade = FADE, rookieRound?: number) {
  const p = players[id];
  if (!p) return 0;
  const age = p.a ?? 26;
  const floor = Math.max(age <= 24 ? 1.5 : 0, rookieRound ? ROOKIE_EDGE[rookieRound - 1] ?? 0 : 0);
  const edge = Math.max((rate.get(id) ?? 0) - (REPLACEMENT[p.p] ?? 7), floor);
  let years = 0;
  for (let y = 1; y <= HORIZON; y++) years += ageFactor(p.p, age + y) * fade ** (y - 1);
  // Stars are scarcer than their points say (two WR2s don't make a WR1), so the edge counts a bit more the bigger it is
  return edge * (1 + edge / 10) * GAMES * years * situation(p);
}

/**
 * What dynasty grading needs beyond points: player ages and situations, scoring rates, current rosters (by
 * roster_id), how strong each team is (z-score of its power rating; positive = contender) and this year's rookie
 * class (player → round drafted).
 */
export type Dynasty = { players: Players; form: Form; rosters?: Map<number, string[]>; contend?: Map<number, number>; rookies?: Map<string, number> };

// A contender's lineup points this season count up to 45% more, and it discounts later seasons harder (fade down
// to 0.65), so front-loaded vets keep their value and slow-burn youth loses some. A weak team the reverse (up to 0.95).
const NOW_TILT = 0.3, FADE_TILT = 0.1;
/** Multiplier for this-season points and the season-to-season fade for outlook, from a team's strength (z-score, capped at ±1.5). */
export function tilt(z = 0) {
  const c = Math.max(-1.5, Math.min(1.5, z));
  return { now: 1 + NOW_TILT * c, fade: FADE - FADE_TILT * c };
}
// Weight of the next HORIZON seasons at a given fade, for rescaling pick values (rookies age into their prime, so all seasons count)
const horizon = (fade: number) => Array.from({ length: HORIZON }, (_, y) => fade ** y).reduce((a, b) => a + b, 0);

/**
 * What an unused pick of each round is worth: this draft's rookies sorted by value (points so far plus outlook),
 * averaged one round's worth at a time (the best ten for a 1st). Stays in round order even when 2nds outdo 1sts.
 */
export function pickValues(picks: DraftPick[], led: Ledger, perRound: number, dyn?: Dynasty) {
  const pts = picks
    .map((p) => (led.get(p.player_id) ?? []).reduce((s, x) => s + x.lift, 0) + (dyn ? outlook(p.player_id, dyn.players, dyn.form, FADE, dyn.rookies?.get(p.player_id)) : 0))
    .sort((a, b) => b - a);
  const rounds = Math.ceil(pts.length / perRound);
  return Array.from({ length: rounds }, (_, r) => {
    const block = pts.slice(r * perRound, (r + 1) * perRound);
    return block.reduce((s, x) => s + x, 0) / block.length;
  });
}

export type Tier = { grade: string; label: string; tone: "win" | "even" | "loss" };

// Trade tiers by "value ratio": what a side got divided by the average side's haul (1 = even; in a 2-team deal 1.6 ≈ an 80/20 split).
const TRADE_TIERS: [number, Tier][] = [
  [1.6, { grade: "A+", label: "Highway robbery", tone: "win" }],
  [1.3, { grade: "A", label: "Steal", tone: "win" }],
  [1.12, { grade: "B+", label: "Won it", tone: "win" }],
  [0.88, { grade: "B", label: "Fair deal", tone: "even" }],
  [0.7, { grade: "C", label: "Slight L", tone: "loss" }],
  [0.4, { grade: "D", label: "Got took", tone: "loss" }],
  [-Infinity, { grade: "F", label: "Fleeced", tone: "loss" }],
];
// Without tilt the sides' ratios mirror around 1, so every side above this means each got what its timeline needed:
// each is graded a win (B+), and the trade line tells the win-win story.
const WINWIN = 1.04;
const NEEDED = TRADE_TIERS[2][1];
/** Under this much combined value nothing in the deal matters enough to judge. */
export const TRADE_MIN_PTS = 40;

// pts: lineup points added for the new team since the trade (lift). future: outlook (an estimate for unused picks).
// by: the team that sent it (matters in three-team deals).
export type Asset = (
  | { kind: "player"; id: string; pts: number; future: number; starts: number }
  | { kind: "pick"; season: string; round: number; from: number; pts: number; future: number; player?: string; estimate: boolean }
  | { kind: "faab"; amount: number; pts: 0; future: 0 }
) & { by?: number };
/**
 * pts and future: what the side received, through its own eyes. value: those combined (pts scaled by its contender
 * tilt). cost: what it sent away, through the same eyes. ratio: 2·value / (value + cost), so 1 is even and, with no
 * tilt, a two-team deal reads the same as comparing the two hauls. age: value-weighted average age of what the side
 * got (picks count as 21-year-olds); null when it got nothing of value. z: team strength (see Dynasty).
 */
export type TradeSide = { rid: number; pts: number; future: number; value: number; cost: number; z: number; age: number | null; assets: Asset[]; ratio: number; tier: Tier | null };
// The shape of the deal: the winner got younger (youth) or older (vets); in a fair deal, one side went young (split).
type Story = "youth" | "vets" | "split";
export type TradeGrade = { sides: TradeSide[]; winner?: TradeSide; loser?: TradeSide; key: TierKey; story?: Story; young?: TradeSide; old?: TradeSide };

type DraftInfo = { season: string; picks: DraftPick[]; slotToRoster: Record<string, number> | null; values: number[] };
/** One asset in a trade: who got it, who sent it, and for players and used picks, the player and the roster that has to keep him. */
type Moved = { a: Asset; to: number; by?: number; who?: string; holder: number };

/**
 * Grades each side of a trade by whether it got more than it gave, both seen through its own eyes: lineup points
 * added since the deal plus outlook, with contenders counting this season more and later seasons less and weak
 * teams the reverse (tilt). So a contender trading youth for a vet who lifts its lineup, and a rebuilder taking
 * that youth, can both come out ahead.
 * Points count only while on the receiving team, so a flipped player's later points belong to the next trade, and
 * his outlook counts only while that team still has him. A pick already used counts the drafted player for the
 * team that drafted him; a future pick counts what that round is worth (pickValues), less for each season away.
 */
export function gradeTrade(t: Transaction, led: Ledger, draft?: DraftInfo, dyn?: Dynasty): TradeGrade {
  const lens = (rid: number) => tilt(dyn?.contend?.get(rid));
  const other = (rid: number) => (t.roster_ids.length === 2 ? t.roster_ids.find((r) => r !== rid) : undefined);
  const pickWorth = (season: string, round: number, fade: number) => {
    const away = draft ? Math.max(0, Number(season) - Number(draft.season) - 1) : 0;
    return (draft?.values[round - 1] ?? 0) * (horizon(fade) / horizon(FADE)) * fade ** away;
  };
  const futureFor = (m: Moved, fade: number) =>
    m.who
      ? dyn && (dyn.rosters?.get(m.holder)?.includes(m.who) ?? true) ? outlook(m.who, dyn.players, dyn.form, fade, dyn.rookies?.get(m.who)) : 0
      : m.a.kind === "pick" ? pickWorth(m.a.season, m.a.round, fade) : 0;
  const worth = (m: Moved, rid: number) => m.a.pts * lens(rid).now + futureFor(m, lens(rid).fade);

  const moved: Moved[] = [];
  for (const [id, to] of Object.entries(t.adds ?? {})) {
    const { lift, starts } = onTeam(led, id, to, t.leg);
    moved.push({ a: { kind: "player", id, pts: lift, future: 0, starts }, to, by: t.drops?.[id] ?? other(to), who: id, holder: to });
  }
  for (const p of [...t.draft_picks].sort((a, b) => a.season.localeCompare(b.season) || a.round - b.round)) {
    const slot = Object.entries(draft?.slotToRoster ?? {}).find(([, r]) => r === p.roster_id)?.[0];
    const used = draft && p.season === draft.season ? draft.picks.find((d) => d.round === p.round && String(d.draft_slot) === slot) : undefined;
    const base = { kind: "pick" as const, season: p.season, round: p.round, from: p.roster_id, future: 0 };
    moved.push(
      used
        ? { a: { ...base, pts: onTeam(led, used.player_id, used.roster_id, 1).lift, player: used.player_id, estimate: false }, to: p.owner_id, by: p.previous_owner_id, who: used.player_id, holder: used.roster_id }
        : { a: { ...base, pts: 0, estimate: true }, to: p.owner_id, by: p.previous_owner_id, holder: p.owner_id }
    );
  }
  for (const w of t.waiver_budget) moved.push({ a: { kind: "faab", amount: w.amount, pts: 0, future: 0 }, to: w.receiver, by: w.sender, holder: w.receiver });
  for (const m of moved) Object.assign(m.a, { future: futureFor(m, lens(m.to).fade), by: m.by });

  const sides = t.roster_ids.map((rid) => {
    const got = moved.filter((m) => m.to === rid);
    const assets = got.map((m) => m.a);
    const value = got.reduce((s, m) => s + worth(m, rid), 0);
    const cost = moved.filter((m) => m.by === rid).reduce((s, m) => s + worth(m, rid), 0);
    const weighted = assets.flatMap((a) => {
      const age = a.kind === "pick" ? (a.player && dyn?.players[a.player]?.a) || 21 : a.kind === "player" ? dyn?.players[a.id]?.a : null;
      return age ? [[age, a.pts + a.future] as const] : [];
    });
    const w = weighted.reduce((s, [, v]) => s + v, 0);
    return {
      rid, assets, value, cost,
      pts: assets.reduce((s, a) => s + a.pts, 0),
      future: assets.reduce((s, a) => s + a.future, 0),
      z: dyn?.contend?.get(rid) ?? 0,
      age: w > 0 ? weighted.reduce((s, [a, v]) => s + a * v, 0) / w : null,
      ratio: value + cost ? (2 * value) / (value + cost) : 1,
    };
  });
  const total = sides.reduce((s, x) => s + x.value, 0);
  const allWin = sides.length > 1 && sides.every((s) => s.ratio >= WINWIN);
  const tierOf = (r: number) => (total < TRADE_MIN_PTS ? null : allWin && r < TRADE_TIERS[1][0] ? NEEDED : TRADE_TIERS.find(([min]) => r >= min)![1]);
  const graded: TradeSide[] = sides.map((s) => ({ ...s, tier: tierOf(s.ratio) }));
  if (total < TRADE_MIN_PTS) return { sides: graded, key: "early" };
  const byRatio = [...graded].sort((a, b) => b.ratio - a.ratio);
  const top = byRatio[0].tier!;
  const key: TierKey = allWin ? "winwin" : top.grade === "A+" ? "robbery" : top.grade === "A" ? "steal" : top.grade === "B+" ? "edge" : "fair";
  const decided = key !== "fair" && key !== "winwin";
  const winner = decided ? byRatio[0] : undefined;
  const loser = decided ? byRatio[byRatio.length - 1] : undefined;
  // Story: an age gap of 3+ years between the two sides that got something of value
  const aged = graded.filter((s) => s.age !== null).sort((a, b) => a.age! - b.age!);
  const [young, old] = [aged[0], aged[aged.length - 1]];
  const gap = young && old && young !== old && old.age! - young.age! >= 3;
  const story: Story | undefined = !gap ? undefined : key === "fair" ? "split" : winner === young ? "youth" : winner === old ? "vets" : undefined;
  return { sides: graded, key, winner, loser, ...(gap && { young, old }), ...(story && { story }) };
}

type TierKey = "robbery" | "steal" | "edge" | "fair" | "winwin" | "early";
const LINES: Record<TierKey, string[]> = {
  robbery: [
    "{W} walked in with a crowbar and left with the good stuff. {L} is still filing the police report.",
    "Somebody check on {L}. {W} took everything but the copper wiring.",
    "This wasn’t a trade, it was a mugging with paperwork. Advantage {W}.",
    "{W} should be legally required to send {L} a fruit basket.",
    "The commissioner should look into this one. {W} got the keys to the franchise; {L} got a coupon.",
    "{L} hit accept like it was the terms and conditions. {W} read the fine print.",
  ],
  steal: [
    "{W} got the better end and knows it. {L} might want to stop answering trade offers for a while.",
    "Clean pickpocket job by {W}. {L} barely felt it.",
    "{W} won this one comfortably. {L}, the receipts are below.",
    "{L} blinked first and {W} cashed in.",
    "{W} sold {L} a timeshare and {L} said thank you.",
  ],
  edge: [
    "{W} nudged ahead on this one. Not a crime, just a slightly better haggle.",
    "Close, but {W} squeezed a little extra juice out of it.",
    "{W} by a nose. {L} can still call it fair at the bar.",
    "{W} wins on points, not by knockout. {L} keeps their dignity, mostly.",
  ],
  fair: [
    "A genuinely fair trade. Nobody got fleeced, which in this league is basically a miracle.",
    "Both sides got what they paid for. Boring, honest and deeply suspicious.",
    "Dead even. Shake hands and go back to plotting against each other.",
    "Balanced like a spreadsheet. Nobody gets a group-chat roast out of this one.",
  ],
  winwin: [
    "Rare sighting: a trade both sides should be happy with. {O} got help for this season, {Y} got the long game.",
    "Everybody wins. {A} and {B} each got what they needed, which is not the same as getting the same thing.",
    "A true dynasty deal: different timelines, both better off. Nobody in the group chat gets to call it a fleece.",
    "{A} and {B} both walked away smiling, and for once neither of them is wrong.",
  ],
  early: [
    "Nothing in this deal moves the needle yet. Check back when somebody does something.",
    "The jury is still out, mostly because nobody involved has done anything yet.",
  ],
};
// Extra lines for the shape of the deal; {Y} got the younger package, {O} the older one.
const STORY_LINES: Record<Story, string[]> = {
  youth: [
    "{W} bought the future and {L} rented the present. The lease is already looking expensive.",
    "{L} went all in on now; {W} went shopping for birth certificates and came out ahead.",
    "Father Time is undefeated, and {W} made sure he’s on {L}’s roster, not theirs.",
  ],
  vets: [
    "{W} took the proven guys and let {L} keep the lottery tickets. So far the tickets aren’t scratching.",
    "Youth is overrated, says {W}, holding the better players. {L} is still waiting on upside.",
    "{L} bet on potential. {W} bet on production. Production is winning.",
  ],
  split: [
    "Classic dynasty swap: {O} wants the trophy now, {Y} wants it in two years. Both can be right.",
    "{O} is loading up for a run while {Y} plays the long game. Fair today; check the scoreboard in two seasons.",
    "Contender meets rebuilder. {O} gets the vets, {Y} gets the youth, and the grade stays even.",
  ],
};

/** A one-liner for the trade, picked from its tier (and story) by transaction ID so it doesn't change between visits. */
export function tradeLine(g: TradeGrade, id: string, name: (rid: number) => string) {
  const list = [...LINES[g.key], ...(g.story ? STORY_LINES[g.story] : [])];
  // {Y}/{O} lines only make sense with an age gap; skip them otherwise
  const usable = list.filter((l) => (g.young && g.old) || !/\{[YO]\}/.test(l));
  const fill: [string, TradeSide | undefined][] = [["{W}", g.winner], ["{L}", g.loser], ["{Y}", g.young], ["{O}", g.old], ["{A}", g.sides[0]], ["{B}", g.sides[1]]];
  return fill.reduce((line, [k, side]) => line.replaceAll(k, side ? name(side.rid) : ""), seeded(usable, id));
}

// Pickup tiers by points the player has put in that team's starting lineup since the move.
const PICKUP_TIERS: [number, Tier][] = [
  [100, { grade: "A+", label: "League winner", tone: "win" }],
  [50, { grade: "A", label: "Waiver gem", tone: "win" }],
  [25, { grade: "B", label: "Solid add", tone: "win" }],
  [10, { grade: "C", label: "Spot starter", tone: "even" }],
  [-Infinity, { grade: "D", label: "Cameo", tone: "loss" }], // started, but barely helped (or a defense went negative)
];
const STASHED: Tier = { grade: "", label: "Stashed", tone: "even" };
const FRESH: Tier = { grade: "", label: "Fresh off the wire", tone: "even" };
const CHURN: Tier = { grade: "F", label: "Churn", tone: "loss" };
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

/**
 * A rookie draft graded by slot within position (see gradeDraft): points scored since the draft plus dynasty
 * outlook. One place, so the draft review and the manager files always agree.
 */
export function gradeRookies(picks: DraftPick[], draftSeason: string, seasons: SeasonInput[], players: Players) {
  const since = seasons.filter((s) => Number(s.season) >= Number(draftSeason));
  const [latest, prior] = [...since].sort((a, b) => Number(b.season) - Number(a.season));
  const rate: Form = latest ? form(latest.weeks, prior?.weeks) : new Map();
  return gradeDraft(
    picks.map((p) => ({ pick_no: p.pick_no, round: p.round, roster_id: p.roster_id, player_id: p.player_id, pos: p.metadata.position || players[p.player_id]?.p || "?" })),
    playerPoints(since),
    new Map(picks.map((p) => [p.player_id, outlook(p.player_id, players, rate)]))
  );
}
