import { test } from "node:test";
import assert from "node:assert/strict";
import type { DraftPick, Matchup, Transaction } from "./sleeper";
import { ageFactor, form, gradePickup, gradeTrade, ledger, onTeam, outlook, pickValues, situation, tilt, tradeLine } from "./moves.ts";

// roster → [player, points, started?] for each week
const wk = (rosters: Record<number, [string, number, boolean?][]>): Matchup[] =>
  Object.entries(rosters).map(([rid, ps]) => ({
    roster_id: Number(rid),
    matchup_id: 1,
    points: 0,
    players: ps.map(([id]) => id),
    starters: ps.filter(([, , s]) => s).map(([id]) => id),
    players_points: Object.fromEntries(ps.map(([id, p]) => [id, p])),
  }));

const tx = (t: Partial<Transaction>): Transaction => ({
  transaction_id: "t1", type: "trade", status: "complete", created: 0, leg: 2, roster_ids: [1, 2],
  adds: null, drops: null, draft_picks: [], waiver_budget: [], settings: null, ...t,
});

test("trade sides only count points scored after the trade, on the team that received them", () => {
  const led = ledger(new Map([
    [1, wk({ 1: [["a", 50, true]], 2: [["b", 50, true]] })], // before the trade: ignored
    [2, wk({ 1: [["b", 30, true]], 2: [["a", 10, true]] })],
    [3, wk({ 1: [["b", 30]], 3: [["a", 10, true]] })], // a flipped to team 3: not team 2's anymore
  ]));
  const g = gradeTrade(tx({ adds: { a: 2, b: 1 } }), led);
  const [one, two] = g.sides;
  assert.equal(one.pts, 60); // b: 30 started + 30 bench, both on team 1
  assert.equal(two.pts, 10); // a: only week 2 on team 2
  assert.equal(g.winner?.rid, 1);
  assert.equal(one.tier?.label, "Highway robbery"); // ratio 60 / 35 ≈ 1.71
  assert.equal(two.tier?.grade, "F");
  assert.match(tradeLine(g, "t1", (r) => `Team ${r}`), /Team 1|Team 2/);
});

test("used picks count the drafted player; future picks count that round's rookie average, in round order", () => {
  // rookies scored r1:10, r2:90 (a 2nd outscored the 1st), so round values are sorted blocks: [90, 10]
  const picks: DraftPick[] = [
    { round: 1, pick_no: 1, draft_slot: 1, roster_id: 2, player_id: "r1", metadata: {} as DraftPick["metadata"] },
    { round: 2, pick_no: 2, draft_slot: 1, roster_id: 2, player_id: "r2", metadata: {} as DraftPick["metadata"] },
  ];
  const led = ledger(new Map([[1, wk({ 2: [["r1", 10, true], ["r2", 90, true]] })]]));
  const values = pickValues(picks, led, 1);
  assert.deepEqual(values, [90, 10]);
  const pick = (season: string, round: number) => ({ season, round, roster_id: 1, owner_id: 2, previous_owner_id: 1 });
  const g = gradeTrade(
    tx({ leg: 1, draft_picks: [pick("2027", 1), pick("2026", 2)] }), // Sleeper sends picks in no particular order
    led,
    { season: "2026", picks, slotToRoster: { "1": 1 }, values }
  );
  const two = g.sides.find((s) => s.rid === 2)!;
  assert.deepEqual(two.assets.map((a) => (a.kind === "pick" ? `${a.season}.${a.round}` : a.kind)), ["2026.2", "2027.1"]); // sorted by season, then round
  assert.deepEqual(two.assets.map((a) => a.pts + a.future), [90, 90]); // 2026 2nd became r2 (90 for team 2); a 2027 1st is worth 90
  assert.equal(g.key, "robbery");
});

test("tiny trades are too early to grade", () => {
  const led = ledger(new Map([[2, wk({ 1: [["a", 8, true]] })]]));
  const g = gradeTrade(tx({ adds: { a: 1 } }), led);
  assert.equal(g.key, "early");
  assert.ok(g.sides.every((s) => s.tier === null));
});

test("pickups grade on lineup points; unstarted adds are stashed if kept, churn if gone; drops that score elsewhere are regrets", () => {
  const led = ledger(new Map([
    [3, wk({ 1: [["k", 12, true], ["s", 9]], 2: [["d", 25]] })],
    [4, wk({ 1: [["k", 9, true], ["s", 9]], 2: [["d", 30]] })],
  ]));
  const rosters = new Map([[1, ["k", "s"]]]);
  const fa = (adds: string[], drops: string[] = [], leg = 3) =>
    gradePickup(tx({ type: "free_agent", roster_ids: [1], leg, adds: Object.fromEntries(adds.map((a) => [a, 1])), drops: Object.fromEntries(drops.map((d) => [d, 1])) }), led, 4, rosters);
  const kicker = fa(["k"], ["d"]);
  assert.equal(kicker.started, 21);
  assert.equal(kicker.tier?.label, "Spot starter");
  assert.deepEqual(kicker.regrets, [{ id: "d", pts: 55, rid: 2 }]);
  assert.equal(fa(["s"]).tier?.label, "Stashed");
  assert.equal(fa(["x"]).tier?.label, "Churn");
  assert.equal(fa(["k"], [], 5).tier?.label, "Fresh off the wire");
  const neg = ledger(new Map([[3, wk({ 1: [["def", -2, true]] })]]));
  assert.equal(gradePickup(tx({ type: "free_agent", roster_ids: [1], leg: 3, adds: { def: 1 } }), neg, 4, new Map()).tier?.label, "Cameo"); // started, went negative
});

test("outlook: same scoring rate is worth more young, on a team, healthy and starting", () => {
  const rate = new Map([["y", 17], ["o", 17], ["fa", 17], ["hurt", 17], ["bench", 17], ["scrub", 3]]);
  const players = {
    y: { n: "Young", p: "RB", t: "ATL", a: 23 },
    o: { n: "Old", p: "RB", t: "ATL", a: 29 },
    fa: { n: "Free", p: "RB", t: null, a: 23 },
    hurt: { n: "Hurt", p: "RB", t: "ATL", a: 23, i: "IR" },
    bench: { n: "Bench", p: "RB", t: "ATL", a: 23, d: 2 },
    scrub: { n: "Scrub", p: "RB", t: "ATL", a: 30 },
  };
  const v = (id: string) => outlook(id, players, rate);
  assert.ok(v("y") > 3 * v("o")); // a 29-year-old RB is near the end
  assert.ok(v("fa") < v("hurt") && v("hurt") < v("y") && v("bench") < v("y"));
  assert.equal(v("scrub"), 0); // below waiver level and too old for upside
  const rook = { r: { n: "Rookie", p: "WR", t: "NYJ", a: 21 } };
  const slow = new Map([["r", 6]]); // a quiet rookie year
  assert.ok(outlook("r", rook, slow, 0.8, 1) > 3 * outlook("r", rook, slow)); // a 1st-round rookie is valued on draft capital, not year-one numbers
  assert.ok(outlook("r", rook, slow, 0.8, 1) > outlook("r", rook, slow, 0.8, 2));
  assert.equal(outlook("r", rook, new Map([["r", 20]]), 0.8, 1), outlook("r", rook, new Map([["r", 20]]))); // a rookie who already beat it keeps his own numbers
  assert.equal(ageFactor("QB", 34), 0.75); // superflex QBs age slowly
  assert.equal(situation({ n: "", p: "WR", t: "KC", a: 25, d: 3 }), 1); // WR3 on the depth chart still starts
});

test("form uses this season's games played, topping up with last season when there are fewer than four", () => {
  const cur = new Map([[1, wk({ 1: [["a", 10], ["b", 20]] })], [2, wk({ 1: [["a", 20], ["b", 0]] })], [3, wk({ 1: [["a", 30]] })], [4, wk({ 1: [["a", 40]] })]]);
  const prev = new Map([[1, wk({ 1: [["a", 99], ["b", 10]] })]]);
  const f = form(cur, prev);
  assert.equal(f.get("a"), 25); // four games this season: last season ignored
  assert.equal(f.get("b"), 15); // one game (a zero is a game missed) plus last season's 10
});

test("dynasty value: future counts only while still rostered; an age gap tells the story", () => {
  const players = { kid: { n: "Kid", p: "WR", t: "DET", a: 22 }, vet: { n: "Vet", p: "WR", t: "DET", a: 31 } };
  const rate = new Map([["kid", 15], ["vet", 15]]);
  const led = ledger(new Map([[3, wk({ 1: [["kid", 15, true]], 2: [["vet", 15, true]] })]]));
  const t = tx({ adds: { kid: 1, vet: 2 } });
  const g = gradeTrade(t, led, undefined, { players, form: rate, rosters: new Map([[1, ["kid"]], [2, ["vet"]]]) });
  assert.equal(g.winner?.rid, 1); // same points so far, but the 22-year-old has years left
  assert.equal(g.story, "youth");
  assert.match(tradeLine(g, "x", (r) => `Team ${r}`), /Team 1/);
  const cut = gradeTrade(t, led, undefined, { players, form: rate, rosters: new Map([[1, []], [2, ["vet"]]]) });
  assert.equal(cut.sides[0].future, 0); // team 1 already cut the kid: his future isn't theirs
  assert.equal(cut.winner?.rid, 2);
});

test("lineup lift: a starter adds his edge over the next man up; a backup who wouldn't start adds nothing", () => {
  const players = { qb: { n: "", p: "QB", t: "KC", a: 28 }, w1: { n: "", p: "WR", t: "KC", a: 25 }, w2: { n: "", p: "WR", t: "KC", a: 25 }, w3: { n: "", p: "WR", t: "KC", a: 25 } };
  const led = ledger(new Map([[1, wk({ 1: [["qb", 20], ["w1", 15], ["w2", 9], ["w3", 4]] })]]), { slots: ["QB", "WR", "FLEX"], players });
  const lift = (id: string) => onTeam(led, id, 1, 1).lift;
  assert.equal(lift("qb"), 20); // nobody else can play QB
  assert.equal(lift("w1"), 11); // 15, replaced by w3's 4
  assert.equal(lift("w2"), 5); // 9, replaced by w3's 4
  assert.equal(lift("w3"), 0); // bench
});

test("contender tilt: a strong team's points now count more and later seasons less, capped", () => {
  assert.deepEqual(tilt(0), { now: 1, fade: 0.8 });
  assert.deepEqual(tilt(1), { now: 1.3, fade: 0.7000000000000001 });
  assert.deepEqual(tilt(9), tilt(1.5));
  // same trade: a vet scoring now for team 1, a kid with a future for team 2
  const players = { kid: { n: "", p: "WR", t: "DET", a: 22 }, vet: { n: "", p: "WR", t: "DET", a: 31 } };
  const led = ledger(new Map([[3, wk({ 1: [["vet", 40, true]], 2: [["kid", 5]] })], [4, wk({ 1: [["vet", 40, true]], 2: [["kid", 5]] })]]));
  const dyn = (z: number) => ({ players, form: new Map([["kid", 13], ["vet", 20]]), contend: new Map([[1, z], [2, -z]]) });
  const t = tx({ adds: { vet: 1, kid: 2 } });
  const even = gradeTrade(t, led, undefined, dyn(0)).sides[0].ratio;
  const contender = gradeTrade(t, led, undefined, dyn(1.5)).sides[0].ratio;
  assert.ok(contender > even); // the vet's points matter more to a team chasing a title
  assert.ok(Math.abs(gradeTrade(t, led, undefined, dyn(0)).sides.reduce((x, y) => x + y.ratio, 0) - 2) < 1e-9); // no tilt: ratios mirror
});

test("contender sends youth to a rebuilder for a vet who carries its lineup: both can win", () => {
  const players = { kid: { n: "", p: "WR", t: "DET", a: 22 }, vet: { n: "", p: "RB", t: "DET", a: 28 } };
  const led = ledger(new Map(Array.from({ length: 6 }, (_, i) => [i + 3, wk({ 1: [["vet", 22, true]], 2: [["kid", 6]] })] as const)));
  const form = new Map([["kid", 14], ["vet", 19]]);
  const t = tx({ adds: { vet: 1, kid: 2 } });
  assert.equal(gradeTrade(t, led, undefined, { players, form }).key, "fair"); // two average teams: an even swap
  const g = gradeTrade(t, led, undefined, { players, form, contend: new Map([[1, 1.5], [2, -1.5]]) });
  assert.equal(g.key, "winwin");
  assert.ok(g.sides.every((s) => s.ratio > 1 && s.tier?.grade === "B+" && s.tier.tone === "win"));
  assert.match(tradeLine(g, "t9", (r) => `Team ${r}`), /Team|both|Everybody|dynasty/);
});
