import { test } from "node:test";
import assert from "node:assert/strict";
import type { DraftPick, Matchup, Transaction } from "./sleeper";
import { gradePickup, gradeTrade, ledger, pickValues, tradeLine } from "./moves.ts";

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
  assert.deepEqual(two.assets.map((a) => a.pts), [90, 90]); // 2026 2nd became r2 (90 for team 2); a 2027 1st is worth 90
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
