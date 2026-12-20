import { test } from "node:test";
import assert from "node:assert/strict";
import { fromLabel, matchLabel, placements, teamPath, type BracketMatch } from "./bracket.ts";

// 2026 winners bracket as Sleeper returned it during week 15 (round 1 live; rosters 6 and 7 on byes)
const winners2026: BracketMatch[] = [
  { m: 1, r: 1, l: null, w: null, t1: 8, t2: 5 },
  { m: 2, r: 1, l: null, w: null, t1: 1, t2: 9 },
  { m: 3, r: 2, l: null, w: null, t1: 6, t2: null, t2_from: { w: 1 } },
  { m: 4, r: 2, l: null, w: null, t1: 7, t2: null, t2_from: { w: 2 } },
  { p: 5, m: 5, r: 2, l: null, w: null, t1: null, t2: null, t1_from: { l: 1 }, t2_from: { l: 2 } },
  { p: 1, m: 6, r: 3, l: null, w: null, t1: null, t2: null, t1_from: { w: 3 }, t2_from: { w: 4 } },
  { p: 3, m: 7, r: 3, l: null, w: null, t1: null, t2: null, t1_from: { l: 3 }, t2_from: { l: 4 } },
];
const losers2026: BracketMatch[] = [
  { m: 1, r: 1, l: null, w: null, t1: 2, t2: 10 },
  { m: 2, r: 1, l: null, w: null, t1: 4, t2: 3 },
  { p: 1, m: 3, r: 2, l: null, w: null, t1: null, t2: null, t1_from: { w: 1 }, t2_from: { w: 2 } },
  { p: 3, m: 4, r: 2, l: null, w: null, t1: null, t2: null, t1_from: { l: 1 }, t2_from: { l: 2 } },
];
// 2025 losers bracket, completed. Sleeper's w = lower scorer (moves toward last place).
const losers2025: BracketMatch[] = [
  { m: 1, r: 1, l: 4, w: 9, t1: 9, t2: 4 },
  { m: 2, r: 1, l: 6, w: 1, t1: 6, t2: 1 },
  { p: 1, m: 3, r: 2, l: 9, w: 1, t1: 9, t2: 1, t1_from: { w: 1 }, t2_from: { w: 2 } },
  { p: 3, m: 4, r: 2, l: 4, w: 6, t1: 4, t2: 6, t1_from: { l: 1 }, t2_from: { l: 2 } },
];

test("labels", () => {
  assert.equal(matchLabel("winners", winners2026[0], 3, 10), "Round 1");
  assert.equal(matchLabel("winners", winners2026[2], 3, 10), "Semifinals");
  assert.equal(matchLabel("winners", winners2026[5], 3, 10), "Championship");
  assert.equal(matchLabel("winners", winners2026[4], 3, 10), "5th place game");
  assert.equal(matchLabel("losers", losers2026[2], 2, 10), "Last-place game");
  assert.equal(matchLabel("losers", losers2026[3], 2, 10), "7th place game");
});

test("placements: losers bracket w finishes below l", () => {
  assert.deepEqual(placements("losers", losers2025[2], 10), { w: 10, l: 9 });
  assert.deepEqual(placements("losers", losers2025[3], 10), { w: 8, l: 7 });
  assert.deepEqual(placements("winners", winners2026[5], 10), { w: 1, l: 2 });
});

test("fromLabel flips meaning in the losers bracket", () => {
  const name = (id: number) => `T${id}`;
  assert.equal(fromLabel("winners", { w: 1 }, winners2026, name), "Winner of T8 vs T5");
  assert.equal(fromLabel("winners", { l: 2 }, winners2026, name), "Loser of T1 vs T9");
  assert.equal(fromLabel("losers", { w: 1 }, losers2026, name), "Loser of T2 vs T10");
  assert.equal(fromLabel("winners", { w: 3 }, winners2026, name), "Winner of the T6 semifinal");
});

test("teamPath during week 15 of 2026", () => {
  const b = { winners: winners2026, losers: losers2026 };
  assert.equal(teamPath(8, b, 15, 15, 10)?.state, "playing");
  const bye = teamPath(7, b, 15, 15, 10);
  assert.equal(bye?.state, "waiting");
  assert.equal(bye?.state === "waiting" && bye.match.m, 4);
  const tb = teamPath(10, b, 15, 15, 10);
  assert.equal(tb?.state === "playing" && tb.kind, "losers");
  assert.equal(teamPath(99, b, 15, 15, 10), null);
});

test("teamPath follows t*_from before Sleeper fills the next game, then reports final place", () => {
  const decidedR1 = losers2026.map((x) => (x.m === 1 ? { ...x, w: 10, l: 2 } : x));
  const p = teamPath(10, { winners: [], losers: decidedR1 }, 15, 15, 10);
  assert.equal(p?.state === "waiting" && p.match.m, 3);
  const done = teamPath(1, { winners: [], losers: losers2025 }, 17, 15, 10);
  assert.deepEqual(done?.state === "done" && done.place, 10);
});

test("bracketTree centres each game between its feeders and sets the placement games aside", async () => {
  const { bracketTree } = await import("./bracket.ts");
  // This league's 2026 winners bracket: two byes, so each semifinal has one feeder
  const b = [
    { m: 1, r: 1, l: null, w: null, t1: 8, t2: 5 },
    { m: 2, r: 1, l: null, w: null, t1: 1, t2: 9 },
    { m: 3, r: 2, l: null, w: null, t1: 6, t2: null, t2_from: { w: 1 } },
    { m: 4, r: 2, l: null, w: null, t1: 7, t2: null, t2_from: { w: 2 } },
    { m: 5, p: 5, r: 2, l: null, w: null, t1: null, t2: null, t2_from: { l: 2 }, t1_from: { l: 1 } },
    { m: 6, p: 1, r: 3, l: null, w: null, t1: null, t2: null, t2_from: { w: 4 }, t1_from: { w: 3 } },
    { m: 7, p: 3, r: 3, l: null, w: null, t1: null, t2: null, t2_from: { l: 4 }, t1_from: { l: 3 } },
  ];
  const t = bracketTree(b);
  const at = (m: number) => t.nodes.find((n) => n.match.m === m)!;
  assert.equal(t.rows, 2);
  assert.equal(t.cols, 3);
  assert.deepEqual([at(1).y, at(3).y, at(2).y, at(4).y, at(6).y], [0.5, 0.5, 1.5, 1.5, 1]);
  assert.deepEqual(at(6).feeds, [3, 4]);
  assert.deepEqual(t.side.map((m) => m.m), [7, 5]); // 3rd place, then 5th
});
