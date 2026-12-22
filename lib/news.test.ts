import { test } from "node:test";
import assert from "node:assert/strict";
import type { Matchup } from "./sleeper";
import type { SeasonInput } from "./stats.ts";
import { headlines, playoffRace, streaks, type GradedMoves } from "./news.ts";

// Every week: 1 plays 2, 3 plays 4. Team 2 scores a lot but always meets team 1; team 3 scores little but always meets team 4.
const week = (pts: [number, number, number, number]): Matchup[] =>
  pts.map((p, i) => ({ roster_id: i + 1, matchup_id: i < 2 ? 1 : 2, points: p }));
const season: SeasonInput = {
  season: "2026",
  leagueId: "test",
  playoffStart: 15,
  lastWeek: 4,
  slots: ["QB"],
  owner: new Map([1, 2, 3, 4].map((r) => [r, `u${r}`])),
  benchOnly: new Set(),
  weeks: new Map([
    [1, week([150, 140, 60, 50])],
    [2, week([150, 140, 60, 50])],
    [3, week([150, 140, 60, 50])],
    [4, week([200, 140, 60, 49])],
  ]),
  winners: [],
  losers: [],
};
const name = (rid: number) => `Team ${rid}.`;

test("streaks count the current run and a tie resets it", () => {
  const runs = streaks(season);
  assert.deepEqual(runs.get(1), { won: true, len: 4 });
  assert.deepEqual(runs.get(2), { won: false, len: 4 });
  const tied = { ...season, lastWeek: 5, weeks: new Map([...season.weeks, [5, week([100, 100, 70, 60])]]) };
  assert.equal(streaks(tied).get(1), undefined);
});

test("headlines report the week, record scores, streaks and luck, only when the data backs them", () => {
  const news = headlines(season, [season], {}, name);
  const by = new Map(news.map((h) => [h.key, h]));
  assert.deepEqual([...by.keys()], ["week", "record-high", "record-low", "streaks", "luck"]);
  assert.equal(by.get("week")!.title, "Team 1 drops 200.0"); // trailing period trimmed mid-sentence
  // Each story opens to a report: every game that week, the record book, every team's luck
  assert.deepEqual(by.get("week")!.report!.rows.map((r) => [r.label, r.value]), [["Team 1 over Team 2", "200.0–140.0"], ["Team 3 over Team 4", "60.0–49.0"]]);
  assert.deepEqual(by.get("record-high")!.report!.rows[0], { label: "1. Team 1", value: "200.0", note: "2026, week 4" });
  assert.equal(by.get("luck")!.report!.rows.length, 4);
  assert.deepEqual(by.get("streaks")!.report!.rows.map((r) => r.value), ["Won 4", "Lost 4", "Won 4", "Lost 4"]);
  assert.equal(by.get("record-high")!.title, "A new league record");
  assert.equal(by.get("streaks")!.title, "Team 1 has won 4 straight");
  // Team 3 wins every week with the league's 3rd-best score: 4–0 against a fair 1.3 wins
  assert.match(by.get("luck")!.body, /^Team 3 is 4–0, about 2\.7 wins better/);
  assert.match(by.get("luck")!.body, /Team 2 is 0–4, 2\.7 wins worse; with an average schedule they’d be about 3–1\.$/);

  // An ordinary week makes no record-book news
  const calm = { ...season, weeks: new Map([...season.weeks, [4, week([139, 138, 62, 61])]]) }; // 7th-best and 7th-worst of 16
  assert.ok(!headlines(calm, [calm], {}, name).some((h) => h.key.startsWith("record")));
});

test("the offseason still has news: recent trades, notable cuts, the rookie draft and the defending champion", () => {
  const now = Date.UTC(2027, 2, 20);
  const day = 24 * 60 * 60 * 1000;
  // Last season ended with team 1 beating team 2 in the final (week 4 here, the first playoff week)
  const last: SeasonInput = { ...season, weeks: new Map(season.weeks), season: "2026", playoffStart: 4, winners: [{ m: 1, r: 1, t1: 1, t2: 2, w: 1, l: 2, p: 1 }] };
  const offseason: SeasonInput = { ...season, season: "2027", lastWeek: 0, weeks: new Map(), winners: [] };
  const trade = (id: string, ago: number) => ({
    t: { transaction_id: id, type: "trade", status: "complete", created: now - ago * day, leg: 1, roster_ids: [1, 2], adds: null, drops: null, draft_picks: [], waiver_budget: [], settings: null },
    g: { sides: [], key: "fair" },
  });
  const cut = (id: string, pid: string, ago: number) => ({
    t: { transaction_id: id, type: "free_agent", status: "complete", created: now - ago * day, leg: 1, roster_ids: [3], adds: null, drops: { [pid]: 3 }, draft_picks: [], waiver_budget: [], settings: null },
    rid: 3,
    started: 0,
  });
  const players = {
    star: { n: "Star Back", p: "RB", t: "GB", a: 24 },
    kid: { n: "Taxi Kid", p: "WR", t: "GB", a: 22 }, // only the youth floor: not news
    old: { n: "Old Star", p: "RB", t: "GB", a: 24 }, // cut too long ago
  };
  // Star Back ran 20 a game last season
  last.weeks.set(1, [...last.weeks.get(1)!.map((m) => (m.roster_id === 3 ? { ...m, players_points: { star: 20, old: 20 } } : m))]);
  const moves = {
    trades: [trade("t-new", 2), trade("t-mid", 10), trade("t-old", 60)],
    pickups: [cut("c1", "star", 1), cut("c2", "kid", 1), cut("c3", "old", 30)],
  } as unknown as GradedMoves;
  const draft = {
    status: "complete",
    picks: [
      { round: 1, pick_no: 2, draft_slot: 2, roster_id: 4, player_id: "r2", metadata: { first_name: "Second", last_name: "Guy", position: "WR", team: "NYJ" } },
      { round: 1, pick_no: 1, draft_slot: 1, roster_id: 3, player_id: "r1", metadata: { first_name: "First", last_name: "Guy", position: "QB", team: "CHI" } },
    ],
  };

  const news = headlines(offseason, [offseason, last], players, name, moves, draft, now);
  assert.deepEqual(news.map((h) => h.key), ["trade-t-new", "trade-t-mid", "wire", "draft", "champ"]); // the 60-day-old trade is old news
  const by = new Map(news.map((h) => [h.key, h]));
  assert.equal(by.get("wire")!.title, "Team 3 cuts Star Back");
  assert.doesNotMatch(by.get("wire")!.body, /Taxi Kid|Old Star/);
  assert.equal(by.get("draft")!.title, "Team 3 takes First Guy first overall");
  assert.equal(by.get("champ")!.title, "Team 1 still holds the 2026 title");
  assert.deepEqual(by.get("draft")!.report!.rows.map((r) => r.label), ["1.01 Team 3", "1.02 Team 4"]);
  assert.deepEqual(by.get("wire")!.report!.rows.map((r) => r.value), ["Star Back"]);
  assert.deepEqual(by.get("champ")!.report!.rows.map((r) => r.label), ["Team 1", "Team 2"]);

  // With nothing recent, the latest trade still makes the page
  const quiet = headlines(offseason, [offseason, last], players, name, { trades: [trade("t-old", 60)], pickups: [] } as unknown as GradedMoves, undefined, now);
  assert.deepEqual(quiet.map((h) => h.key), ["trade-t-old", "champ"]);
});

test("stories about what's coming: the trade deadline and the playoff race a week ahead, both finals once set", () => {
  // Week 5 is being played. Teams 1 and 3 are 4–0, teams 2 and 4 are 0–4; two make the playoffs.
  const keys = (s: SeasonInput) => headlines(s, [s], {}, name).map((h) => h.key);
  const deadline = { ...season, playoffTeams: 2, tradeDeadline: 6 };
  const d = headlines(deadline, [deadline], {}, name)[0];
  assert.equal(d.title, "One week to the trade deadline");
  assert.match(d.body, /^Team 2 and Team 4 sit two or more games out/); // trades not loaded yet: no count
  const withTrades = headlines(deadline, [deadline], {}, name, { trades: [], pickups: [] })[0];
  assert.match(withTrades.body, /^0 trades so far this season\. Team 2/);
  assert.deepEqual(d.report!.rows.map((r) => r.note!.split(" · ")[0]), ["Buyer", "Buyer", "Seller", "Seller"]);
  assert.ok(!keys({ ...deadline, tradeDeadline: 8 }).includes("deadline")); // two weeks out: not yet
  assert.ok(!keys({ ...deadline, tradeDeadline: 99 }).includes("deadline")); // no deadline at all

  const race = { ...season, playoffTeams: 2, playoffStart: 6 };
  const r = headlines(race, [race], {}, name)[0];
  assert.equal(r.title, "The playoff field is set with a week to spare");
  assert.deepEqual(r.report!.rows.map((x) => x.note), ["Clinched", "Clinched", "Eliminated", "Eliminated"]);
  // With three spots, team 2 and team 4 (0–4) can't catch a 4–0 team but can still tie each other: both alive
  assert.deepEqual(playoffRace(race, 3, 1).map((t) => t.status), ["Clinched", "Clinched", "In for now", "Out for now"]);
  assert.match(headlines({ ...race, playoffTeams: 3 }, [race], {}, name)[0].title, /^One week left, one playoff spot still open$/);

  // Both finals are in week 5, the week being played: week 4 is scored, so both teams are known
  const finals = {
    ...season,
    playoffStart: 5,
    winners: [{ m: 1, r: 1, p: 1, t1: 1, t2: 3, w: null, l: null }],
    losers: [{ m: 1, r: 1, p: 1, t1: 2, t2: 4, w: null, l: null }],
  };
  const f = new Map(headlines(finals, [finals], {}, name).map((h) => [h.key, h]));
  assert.equal(f.get("championship")!.title, "Team 1 and Team 3 play for the title");
  assert.equal(f.get("toilet")!.title, "Team 2 and Team 4 play to stay out of last");
  assert.match(f.get("championship")!.body, /They didn’t meet in the regular season\.$/);
  assert.equal(f.get("championship")!.report!.rows[0].note, "1st seed · 650.0 points for · 200.0 last week");
  // Not before both teams are known, and gone once it's decided
  assert.ok(!keys({ ...finals, winners: [{ ...finals.winners[0], t2: null }] }).includes("championship"));
  assert.ok(!keys({ ...finals, winners: [{ ...finals.winners[0], w: 1, l: 3 }] }).includes("championship"));
});
