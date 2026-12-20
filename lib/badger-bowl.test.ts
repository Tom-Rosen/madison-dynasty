import { test } from "node:test";
import assert from "node:assert/strict";
import type { Matchup } from "./sleeper";
import type { SeasonInput } from "./stats.ts";
import { badgerBowl, bowlStory, roman } from "./badger-bowl.ts";

const players = { qa: { n: "QB A", p: "QB", t: "KC", a: 28 }, wa: { n: "WR A", p: "WR", t: "KC", a: 25 }, qb: { n: "QB B", p: "QB", t: "BUF", a: 28 }, wb: { n: "WR B", p: "WR", t: "BUF", a: 25 }, bb: { n: "Bench B", p: "WR", t: "BUF", a: 25 } };
const m = (rid: number, mid: number, starters: [string, number][], bench: [string, number][] = []): Matchup => ({
  roster_id: rid, matchup_id: mid, points: starters.reduce((t, [, p]) => t + p, 0),
  starters: starters.map(([id]) => id), starters_points: starters.map(([, p]) => p),
  players: [...starters, ...bench].map(([id]) => id), players_points: Object.fromEntries([...starters, ...bench]),
});
const season: SeasonInput = {
  season: "2025", leagueId: "x", playoffStart: 3, lastWeek: 3, slots: ["QB", "WR"],
  owner: new Map([[1, "a"], [2, "b"]]), benchOnly: new Set(),
  weeks: new Map([
    [1, [m(1, 1, [["qa", 20], ["wa", 10]]), m(2, 1, [["qb", 25], ["wb", 10]])]],
    [2, [m(1, 1, [["qa", 22], ["wa", 12]]), m(2, 1, [["qb", 15], ["wb", 9]])]],
    [3, [m(1, null as unknown as number, [["qa", 30], ["wa", 8]]), m(2, null as unknown as number, [["qb", 12], ["wb", 3]], [["bb", 20]])]],
  ]),
  winners: [{ m: 1, r: 1, t1: 1, t2: 2, w: 1, l: 2, p: 1 }],
  losers: [],
};

test("the Badger Bowl reads the title game: score, seeds, series, MVP and the loser's bench blunder", () => {
  const b = badgerBowl(season, players)!;
  assert.equal(b.week, 3);
  assert.deepEqual([b.winner.rid, b.winner.pts, b.loser.pts], [1, 38, 15]);
  assert.equal(b.mvp.id, "qa");
  assert.deepEqual(b.meetings.map((x) => x.winner), [2, 1]); // split the season series
  assert.deepEqual([b.blunder?.benched.id, b.blunder?.started.id, b.blunder?.gap], ["bb", "wb", 17]);
  const story = bowlStory(b, 1, (r) => `Team ${r}`, (id) => players[id as keyof typeof players].n).join(" ");
  assert.match(story, /Badger Bowl I put the/);
  assert.match(story, /rubber match/);
  assert.match(story, /MVP: QB A \(QB\) with 30\.0 points, 79% of Team 1/);
  assert.match(story, /left 17\.0 points on the bench with Bench B, not that it would have mattered/); // smaller than the margin
});

test("no Badger Bowl until the final is decided; numerals", () => {
  assert.equal(badgerBowl({ ...season, winners: [{ m: 1, r: 1, t1: 1, t2: 2, w: null, l: null, p: 1 }] }, players), undefined);
  assert.deepEqual([1, 4, 9, 14, 2026].map(roman), ["I", "IV", "IX", "XIV", "MMXXVI"]);
});

test("stat lines lead with the position's job", async () => {
  const { statLine } = await import("./badger-bowl.ts");
  assert.equal(statLine("QB", { gp: 1, pass_cmp: 23, pass_att: 35, pass_yd: 289, pass_td: 2, pass_int: 1, rush_att: 7, rush_yd: 27, rush_td: 2, fum_lost: 1 }), "23/35, 289 yds, 2 TD, 1 INT · 7 car, 27 yds, 2 TD · 1 fum lost");
  assert.equal(statLine("WR", { gp: 1, rec: 7, rec_tgt: 9, rec_yd: 60, rec_td: 2, rush_att: 1, rush_yd: 3 }), "7/9 rec, 60 yds, 2 TD");
  assert.equal(statLine("RB", { gp: 1, rush_att: 18, rush_yd: 95, rec: 3, rec_tgt: 4, rec_yd: 20 }), "18 car, 95 yds · 3/4 rec, 20 yds");
  assert.equal(statLine("K", { gp: 1, fgm: 3, fga: 4, fgm_lng: 52, xpm: 3, xpa: 3 }), "3/4 FG, long 52, 3/3 XP");
  assert.equal(statLine("DEF", { gp: 1, pts_allow: 13, sack: 1, int: 0 }), "13 pts allowed, 1 sack");
  assert.equal(statLine("WR", undefined), "Did not play");
});
