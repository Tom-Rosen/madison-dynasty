import { test } from "node:test";
import assert from "node:assert/strict";
import type { Matchup, Players } from "./sleeper";
import { allPlay, gradeDraft, managerCareer, optimalPoints, powerRatings, recordBook, series, seriesFrom, weekGames, weekReport, type SeasonInput } from "./stats.ts";

const players: Players = {
  q1: { n: "QB One", p: "QB", t: null, a: 25 },
  q2: { n: "QB Two", p: "QB", t: null, a: 25 },
  r1: { n: "RB One", p: "RB", t: null, a: 25 },
  r2: { n: "RB Two", p: "RB", t: null, a: 25 },
  w1: { n: "WR One", p: "WR", t: null, a: 25 },
  tx: { n: "Taxi Guy", p: "RB", t: null, a: 21 },
};

const m = (roster_id: number, matchup_id: number | null, points: number, extra: Partial<Matchup> = {}): Matchup => ({ roster_id, matchup_id, points, ...extra });

function season(weeks: Matchup[][], over: Partial<SeasonInput> = {}): SeasonInput {
  return {
    season: "2025",
    leagueId: "test",
    playoffStart: 15,
    lastWeek: weeks.length,
    slots: ["QB", "RB", "FLEX", "SUPER_FLEX"],
    owner: new Map([1, 2, 3, 4].map((r) => [r, `u${r}`])),
    benchOnly: new Set(),
    weeks: new Map(weeks.map((w, i) => [i + 1, w])),
    winners: [],
    losers: [],
    ...over,
  };
}

test("best lineup fills tight slots first, so the second QB lands in superflex", () => {
  const pool = [{ pos: "QB", pts: 30 }, { pos: "QB", pts: 20 }, { pos: "RB", pts: 10 }, { pos: "RB", pts: 8 }, { pos: "WR", pts: 5 }];
  assert.equal(optimalPoints(["SUPER_FLEX", "FLEX", "QB", "RB"], pool), 30 + 10 + 8 + 20);
  assert.equal(optimalPoints(["QB", "RB"], [{ pos: "WR", pts: 9 }]), 0); // empty slots score nothing
});

test("playoff weeks use bracket games, since Sleeper leaves Toilet Bowl games unpaired", () => {
  const wk = [m(1, 1, 100), m(2, 1, 90), m(3, null, 80), m(4, null, 70)];
  const s = season([wk], {
    playoffStart: 1,
    winners: [{ m: 1, r: 1, t1: 1, t2: 2, w: 1, l: 2, p: 1 }],
    losers: [{ m: 1, r: 1, t1: 3, t2: 4, w: 4, l: 3, p: 1 }],
  });
  const games = weekGames(s, 1);
  assert.deepEqual(games.map((g) => [g.a.rid, g.b.rid, g.tag]), [[1, 2, "winners"], [3, 4, "losers"]]);
  // Losers-bracket w (roster 4, the lower scorer) finishes last; winners-bracket w is champion.
  assert.deepEqual(managerCareer([s], "u1").titles, ["2025"]);
  assert.deepEqual(managerCareer([s], "u4").lasts, ["2025"]);
});

test("all-play counts every team against every other team each week", () => {
  const s = season([[m(1, 1, 100), m(2, 1, 90), m(3, 2, 80), m(4, 2, 80)]]);
  const rec = allPlay(s);
  assert.deepEqual(rec.get(1), { w: 3, l: 0, t: 0 });
  assert.deepEqual(rec.get(3), { w: 0, l: 2, t: 1 });
});

test("power ratings shrink toward the average when weekly noise dwarfs the gap between teams", () => {
  const noisy = season([
    [m(1, 1, 130), m(2, 1, 70), m(3, 2, 100), m(4, 2, 100)],
    [m(1, 1, 110), m(2, 1, 90), m(3, 2, 101), m(4, 2, 99)],
    [m(1, 1, 132), m(2, 1, 72), m(3, 2, 100), m(4, 2, 100)],
  ]);
  const p = powerRatings(noisy);
  assert.ok(p.shrink > 0 && p.shrink < 1, `shrink ${p.shrink}`);
  const avg = p.rows.reduce((s, r) => s + r.ppg, 0) / p.rows.length;
  const t1 = p.rows.find((r) => r.rid === 1)!;
  assert.ok(Math.abs(t1.rating - avg) < Math.abs(t1.ppg - avg), "rating sits closer to the league mean than raw ppg");
  assert.equal(p.rows[0].rid, 1);
  assert.equal(powerRatings(noisy, 1).shrink, 1); // one week: nothing to estimate noise from, so raw averages
});

test("streaks carry across seasons and the worst call compares only eligible, startable bench players", () => {
  const lineup = { starters: ["q1", "r2", "w1", "q2"], starters_points: [20, 2, 5, 3], players: ["q1", "r2", "w1", "q2", "r1", "tx"], players_points: { q1: 20, r2: 2, w1: 5, q2: 3, r1: 15, tx: 40 } };
  const a = season([[m(1, 1, 30, lineup), m(2, 1, 10), m(3, 2, 1), m(4, 2, 2)]], { benchOnly: new Set(["tx"]) });
  const b = season([[m(1, 1, 120), m(2, 1, 100), m(3, 2, 1), m(4, 2, 2)]], { season: "2026" });

  const report = weekReport(a, 1, players)!;
  // r1 (15) should have started at RB over r2 (2); the taxi RB's 40 doesn't count, he couldn't play.
  assert.equal(report.worstCall?.benched.id, "r1");
  assert.equal(report.worstCall?.gap, 13);
  assert.equal(report.managed.find((x) => x.rid === 1)?.best, 20 + 15 + 5 + 3); // QB, RB r1, FLEX w1, SF q2

  const book = recordBook([b, a], players);
  assert.deepEqual([book.winStreak[0].owner, book.winStreak[0].len], ["u1", 2]);
});

test("a series reads the same from either side, with the longest run and biggest wins", () => {
  const g = (week: number, a: number, b: number) => ({ season: "2025", week, a: { rid: 1, owner: "u1", pts: a }, b: { rid: 2, owner: "u2", pts: b } });
  const [pair] = series([g(1, 100, 90), g(2, 80, 120), g(3, 110, 100), g(4, 130, 95)]);
  const mine = seriesFrom(pair, "u1");
  assert.deepEqual([mine.w, mine.l, mine.run?.won, mine.run?.len], [3, 1, true, 2]);
  assert.equal(mine.bigWin?.diff, 35);
  assert.equal(mine.bigLoss?.diff, -40);
  const theirs = seriesFrom(pair, "u2");
  assert.deepEqual([theirs.w, theirs.l, theirs.bigWin?.diff], [1, 3, 40]);
  assert.equal(theirs.avg, -mine.avg);
});

test("draft grades compare each pick with the same slot at its position", () => {
  const picks = [
    { pick_no: 1, round: 1, roster_id: 1, player_id: "qbA", pos: "QB" },
    { pick_no: 2, round: 1, roster_id: 2, player_id: "qbB", pos: "QB" },
    { pick_no: 3, round: 2, roster_id: 2, player_id: "wrA", pos: "WR" },
  ];
  const { rows, teams } = gradeDraft(picks, new Map([["qbA", 100], ["qbB", 300], ["wrA", 50]]));
  const qbA = rows.find((r) => r.player_id === "qbA")!;
  const qbB = rows.find((r) => r.player_id === "qbB")!;
  // First QB taken should have been the best QB: he scored 100 where the slot returned 300.
  assert.deepEqual([qbA.posDrafted, qbA.posFinish, qbA.poe], [1, 2, -200]);
  assert.deepEqual([qbB.posDrafted, qbB.posFinish, qbB.poe], [2, 1, 200]);
  assert.equal(rows.find((r) => r.player_id === "wrA")!.poe, 0); // only WR taken: met its own slot
  assert.deepEqual(teams.map((t) => [t.rid, t.poe]), [[2, 200], [1, -200]]);
  assert.ok(teams[0].grade < teams[1].grade, "the team that found the better QB grades higher");
});

test("luck counts a tie as half a win on both sides", async () => {
  const { luck } = await import("./stats.ts");
  // Team 1: beats 2 (100–90), ties 3 (80–80). All-play: week 1 beats 2,3,4 (3–0); week 2 beats 4, ties 3, loses to 2 (1–1–1)
  const s = season([
    [m(1, 1, 100), m(2, 1, 90), m(3, 2, 95), m(4, 2, 60)],
    [m(1, 1, 80), m(3, 1, 80), m(2, 2, 85), m(4, 2, 70)],
  ]);
  const x = luck(s).get(1)!;
  assert.equal(x.games, 2);
  assert.equal(x.pct, 4.5 / 6); // (4 wins + half of 1 tie) / 6
  assert.ok(Math.abs(x.luck - (1.5 - 1.5)) < 1e-9); // 1 win + half a tie, against 0.75 × 2 games
});

test("runs: a tie ends a run, and each run knows its first and last game", async () => {
  const { runs } = await import("./stats.ts");
  const r = runs([1, 2, 0, -1, -1, 3].map((diff, g) => ({ g, diff })));
  assert.deepEqual(r, [
    { won: true, len: 2, from: 0, to: 1 },
    { won: false, len: 2, from: 3, to: 4 },
    { won: true, len: 1, from: 5, to: 5 },
  ]);
});
