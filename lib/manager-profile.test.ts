import { test } from "node:test";
import assert from "node:assert/strict";
import type { Matchup } from "./sleeper";
import type { SeasonInput } from "./stats.ts";
import { allTimeTeam, autoBrief, managerProfile } from "./manager-profile.ts";

const players = { q1: { n: "Q1", p: "QB", t: "KC", a: 28 }, q2: { n: "Q2", p: "QB", t: "KC", a: 28 }, w1: { n: "W1", p: "WR", t: "KC", a: 25 }, w2: { n: "W2", p: "WR", t: "KC", a: 25 } };
const m = (rid: number, mid: number, starters: [string, number][]): Matchup => ({
  roster_id: rid, matchup_id: mid, points: starters.reduce((t, [, p]) => t + p, 0),
  starters: starters.map(([id]) => id), starters_points: starters.map(([, p]) => p),
  players: starters.map(([id]) => id), players_points: Object.fromEntries(starters),
});
// Team 1 (owner "a") wins two close ones and a blowout over team 2 (owner "b")
const season: SeasonInput = {
  season: "2025", leagueId: "x", playoffStart: 9, lastWeek: 3, slots: ["QB", "SUPER_FLEX"],
  owner: new Map([[1, "a"], [2, "b"]]), benchOnly: new Set(),
  weeks: new Map([
    [1, [m(1, 1, [["q1", 20], ["w1", 10]]), m(2, 1, [["q2", 25], ["w2", 0]])]],
    [2, [m(1, 1, [["q1", 22], ["w1", 12]]), m(2, 1, [["q2", 20], ["w2", 10]])]],
    [3, [m(1, 1, [["q1", 60], ["w1", 8]]), m(2, 1, [["q2", 12], ["w2", 3]])]],
  ]),
  winners: [], losers: [],
};

test("a manager profile: record, close games, blowouts, streaks and rivals", () => {
  const p = managerProfile([season], "a", players);
  assert.equal(p.games, 3);
  assert.equal(p.winPct, 1);
  assert.equal(p.ppgRank, 1);
  assert.deepEqual([p.close.w, p.close.l], [2, 0]); // 30–25 and 34–30
  assert.deepEqual([p.blowouts.w, p.blowouts.l], [1, 0]); // 68–15
  assert.equal(p.streaks.win?.len, 3);
  assert.equal(p.streaks.loss, undefined);
  assert.equal(p.owns?.owner, "b");
  assert.equal(p.ownedBy, undefined);
  const brief = autoBrief(p, "Tom", () => "Team B", "a");
  assert.match(brief, /Tom scores 44\.0 a week, 1st in the league/);
  assert.match(brief, /Has Team B's number, 3–0/);
});

test("the all-time team fills tight slots first and uses a player once", () => {
  // the QB slot is filled first, so the superflex gets the WR rather than leaving QB empty
  const rows = allTimeTeam([season], "b", players);
  assert.deepEqual(rows.map((r) => [r.slot, r.id, r.pts, r.starts]), [["QB", "q2", 57, 3], ["SUPER_FLEX", "w2", 13, 3]]);
});

test("trade summary: no 'best trade' when every deal lost, and the sender is who sent the goods", async () => {
  const { tradeSummary } = await import("./manager-profile.ts");
  const tx = (id: string, roster_ids: number[]) => ({ transaction_id: id, type: "trade", status: "complete", created: 0, leg: 1, roster_ids, adds: null, drops: null, draft_picks: [], waiver_budget: [], settings: null }) as const;
  const side = (rid: number, value: number, cost: number, by?: number) => ({ rid, value, cost, assets: by ? [{ kind: "faab", amount: 1, pts: 0, future: 0, by }] : [] });
  const grades = new Map([
    ["a", { sides: [side(1, 10, 60, 2)] }],
    ["b", { sides: [side(1, 20, 30, 3)] }], // three-team deal: the goods came from team 3, not team 2 listed first
  ]) as never;
  const s = tradeSummary(1, [tx("a", [1, 2]), tx("b", [1, 2, 3])] as never, grades);
  assert.equal(s.count, 2);
  assert.equal(s.best, undefined);
  assert.equal(s.worst?.net, -50);
  const won = tradeSummary(1, [tx("b", [1, 2, 3])] as never, new Map([["b", { sides: [side(1, 50, 20, 3)] }]]) as never);
  assert.deepEqual(won.best?.from, [3]);
});

test("longest held: earliest on the roster first, then by points", async () => {
  const { longestHeld } = await import("./manager-profile.ts");
  // q1 and w1 were both there from week 1 (q1 scored more); zz never played for this team
  assert.deepEqual(longestHeld([season], 1, ["w1", "q1", "zz"]).map((x) => [x.id, x.since.week]), [["q1", 1], ["w1", 1]]);
});

test("an expansion manager with no games yet gets a file, not NaN or a crash", () => {
  const fresh: SeasonInput = { ...season, season: "2027", owner: new Map([[11, "new"]]), weeks: new Map(), lastWeek: 0 };
  const p = managerProfile([season, fresh], "new", players);
  assert.equal(p.games, 0);
  assert.equal(p.winPct, 0);
  assert.deepEqual(allTimeTeam([season, fresh], "new", players), []);
  const brief = autoBrief(p, "Newbie", () => "Team B", "new");
  assert.doesNotMatch(brief, /NaN|undefined|Infinity|1st in the league/);
});
