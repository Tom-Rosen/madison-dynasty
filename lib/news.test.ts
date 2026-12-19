import { test } from "node:test";
import assert from "node:assert/strict";
import type { Matchup } from "./sleeper";
import type { SeasonInput } from "./stats.ts";
import { headlines, streaks } from "./news.ts";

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
  assert.equal(by.get("record-high")!.title, "A new league record");
  assert.equal(by.get("streaks")!.title, "Team 1 has won 4 straight");
  // Team 3 wins every week with the league's 3rd-best score: 4–0 against a fair 1.3 wins
  assert.match(by.get("luck")!.body, /^Team 3 is 4–0, about 2\.7 wins better/);
  assert.match(by.get("luck")!.body, /Team 2 is 0–4, 2\.7 wins worse; with an average schedule they’d be about 3–1\.$/);

  // An ordinary week makes no record-book news
  const calm = { ...season, weeks: new Map([...season.weeks, [4, week([139, 138, 62, 61])]]) }; // 7th-best and 7th-worst of 16
  assert.ok(!headlines(calm, [calm], {}, name).some((h) => h.key.startsWith("record")));
});
