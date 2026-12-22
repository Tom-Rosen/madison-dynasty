// Pure league math (no React, no fetch) so it runs under `node --test`: best lineups, weekly awards,
// power ratings, the record book, head-to-head and manager careers.
import { placements, roundWeek, type BracketMatch } from "./bracket.ts";
import { POSITIONS } from "./format.ts";
import type { Matchup, Players } from "./sleeper";

export type SeasonInput = {
  season: string;
  leagueId: string;
  playoffStart: number;
  playoffTeams?: number; // how many teams make the playoffs
  tradeDeadline?: number; // the week trading locks, if the league has a deadline
  lastWeek: number; // last fully scored week
  slots: string[]; // starting slots in Sleeper's order (roster_positions without BN)
  owner: Map<number, string>; // roster_id → manager (Sleeper user_id)
  benchOnly: Set<string>; // taxi and IR: rostered but not allowed to start
  weeks: Map<number, Matchup[]>;
  winners: BracketMatch[];
  losers: BracketMatch[];
};
export type Side = { rid: number; owner: string; pts: number };
export type Game = { season: string; week: number; a: Side; b: Side; tag?: "winners" | "losers" };
export type PlayerWeek = { id: string; pos: string; pts: number; started: boolean };

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);
const variance = (xs: number[]) => (xs.length < 2 ? 0 : sum(xs.map((x) => (x - mean(xs)) ** 2)) / (xs.length - 1));
export const margin = (g: Game) => Math.abs(g.a.pts - g.b.pts);

const FLEX: Record<string, string[]> = {
  FLEX: ["RB", "WR", "TE"],
  SUPER_FLEX: ["QB", "RB", "WR", "TE"],
  REC_FLEX: ["WR", "TE"],
  WRRB_FLEX: ["WR", "RB"],
};
export const eligible = (slot: string) => FLEX[slot] ?? [slot];

/** Best possible score: fill the tightest slots first with the best eligible player (exact for nested flex slots like FLEX inside SUPER_FLEX). */
export function optimalPoints(slots: string[], pool: { pos: string; pts: number }[]) {
  const left = [...pool].sort((a, b) => b.pts - a.pts);
  let total = 0;
  for (const slot of [...slots].sort((a, b) => eligible(a).length - eligible(b).length)) {
    const i = left.findIndex((p) => eligible(slot).includes(p.pos));
    if (i >= 0) total += left.splice(i, 1)[0].pts;
  }
  return total;
}

/** Real games of one week: matchup pairs in the regular season, bracket games in the playoffs (Sleeper leaves Toilet Bowl games unpaired). */
export function weekGames(s: SeasonInput, week: number): Game[] {
  const list = s.weeks.get(week) ?? [];
  const pts = new Map(list.map((m) => [m.roster_id, m.points]));
  const side = (rid: number): Side => ({ rid, owner: s.owner.get(rid) ?? `roster-${rid}`, pts: pts.get(rid) ?? 0 });
  if (week >= s.playoffStart) {
    return (["winners", "losers"] as const).flatMap((tag) =>
      (tag === "winners" ? s.winners : s.losers)
        .filter((m) => roundWeek(m.r, s.playoffStart) === week && m.t1 && m.t2)
        .map((m) => ({ season: s.season, week, a: side(m.t1!), b: side(m.t2!), tag }))
    );
  }
  const pairs = new Map<number, number[]>();
  for (const m of list) if (m.matchup_id != null) pairs.set(m.matchup_id, [...(pairs.get(m.matchup_id) ?? []), m.roster_id]);
  return [...pairs.values()].filter((p) => p.length === 2).map(([a, b]) => ({ season: s.season, week, a: side(a), b: side(b) }));
}

export const seasonGames = (s: SeasonInput) => Array.from({ length: s.lastWeek }, (_, i) => weekGames(s, i + 1)).flat();
const regularWeeks = (s: SeasonInput, upTo = s.lastWeek) =>
  Array.from({ length: Math.min(upTo, s.lastWeek, s.playoffStart - 1) }, (_, i) => i + 1);

export function playerWeeks(m: Matchup, players: Players): PlayerWeek[] {
  const started = new Set(m.starters ?? []);
  return (m.players ?? []).map((id) => ({ id, pos: players[id]?.p ?? "?", pts: m.players_points?.[id] ?? 0, started: started.has(id) }));
}


/** The week's awards: high and low, blowout and closest, lineup efficiency, the worst start/sit call and the best player at each position. */
export function weekReport(s: SeasonInput, week: number, players: Players) {
  const games = weekGames(s, week);
  if (!games.length) return undefined;
  const sides = games.flatMap((g) => [g.a, g.b]);
  const byRid = new Map((s.weeks.get(week) ?? []).map((m) => [m.roster_id, m]));

  const managed = sides
    .map(({ rid }) => {
      const m = byRid.get(rid)!;
      const actual = sum(m.starters_points ?? []);
      const best = optimalPoints(s.slots, playerWeeks(m, players).filter((p) => p.started || !s.benchOnly.has(p.id)));
      return { rid, actual, best, pct: best > 0 ? Math.min(1, actual / best) : 1 };
    })
    .sort((a, b) => b.pct - a.pct);

  let worstCall: { rid: number; started: PlayerWeek | null; benched: PlayerWeek; gap: number } | undefined;
  for (const { rid } of sides) {
    const m = byRid.get(rid)!;
    const pw = playerWeeks(m, players);
    const bench = pw.filter((p) => !p.started && !s.benchOnly.has(p.id));
    (m.starters ?? []).forEach((id, i) => {
      const startedPts = m.starters_points?.[i] ?? 0;
      const better = bench.filter((p) => eligible(s.slots[i]).includes(p.pos)).sort((a, b) => b.pts - a.pts)[0];
      const gap = better ? better.pts - startedPts : 0;
      if (better && gap > (worstCall?.gap ?? 0)) worstCall = { rid, started: pw.find((p) => p.id === id) ?? null, benched: better, gap };
    });
  }

  const everyone = sides.flatMap(({ rid }) => playerWeeks(byRid.get(rid)!, players).map((p) => ({ ...p, rid })));
  const teamOfWeek = POSITIONS.map((pos) => everyone.filter((p) => p.pos === pos).sort((a, b) => b.pts - a.pts)[0]).filter(Boolean);

  const byPts = [...sides].sort((a, b) => b.pts - a.pts);
  const byMargin = [...games].sort((a, b) => margin(b) - margin(a));
  return {
    week,
    playoffs: week >= s.playoffStart,
    high: byPts[0],
    low: byPts[byPts.length - 1],
    blowout: byMargin[0],
    closest: byMargin[byMargin.length - 1],
    managed,
    worstCall,
    teamOfWeek,
  };
}

export type Rec = { w: number; l: number; t: number };

/** Record if every team played every other team each regular-season week, through `upTo`. */
export function allPlay(s: SeasonInput, upTo = s.lastWeek) {
  const rec = new Map<number, Rec>();
  for (const week of regularWeeks(s, upTo)) {
    const sides = weekGames(s, week).flatMap((g) => [g.a, g.b]);
    for (const x of sides) {
      const r = rec.get(x.rid) ?? { w: 0, l: 0, t: 0 };
      for (const y of sides) if (y !== x) x.pts > y.pts ? r.w++ : x.pts < y.pts ? r.l++ : r.t++;
      rec.set(x.rid, r);
    }
  }
  return rec;
}

/**
 * Schedule luck per team: real regular-season wins minus what its scores would earn against an average schedule
 * (its all-play win rate times games played). Ties count as half a win on both sides.
 */
export function luck(s: SeasonInput, upTo = s.lastWeek) {
  const reg = regularSeason({ ...s, lastWeek: Math.min(upTo, s.lastWeek) });
  const field = allPlay(s, upTo);
  return new Map(
    [...reg].map(([rid, r]) => {
      const ap = field.get(rid) ?? { w: 0, l: 0, t: 0 };
      const games = r.w + r.l + r.t;
      const pct = (ap.w + ap.t / 2) / (ap.w + ap.l + ap.t || 1);
      return [rid, { r, games, pct, fair: pct * games, luck: r.w + r.t / 2 - pct * games }];
    })
  );
}

export type Run<G> = { won: boolean; len: number; from: G; to: G };
/** Every run of wins or of losses in `xs` (oldest first; diff = my points minus theirs). A tie ends a run. */
export function runs<G>(xs: { g: G; diff: number }[]): Run<G>[] {
  const out: Run<G>[] = [];
  let cur: Run<G> | undefined;
  for (const { g, diff } of xs) {
    if (diff === 0) cur = undefined;
    else if (cur && cur.won === diff > 0) Object.assign(cur, { len: cur.len + 1, to: g });
    else out.push((cur = { won: diff > 0, len: 1, from: g, to: g }));
  }
  return out;
}

const GRADES: [number, string][] = [[1.25, "A+"], [0.75, "A"], [0.4, "A-"], [0.15, "B+"], [-0.15, "B"], [-0.4, "B-"], [-0.75, "C+"], [-1.25, "C"], [-Infinity, "D"]];

/**
 * Points per week pulled toward the league average by how much of the gap between teams is real so far:
 * shrink = signal / (signal + noise / weeks), where noise is the typical week-to-week swing of one team
 * and signal is how far apart team averages are beyond what that noise alone would produce.
 */
export function powerRatings(s: SeasonInput, upTo = s.lastWeek) {
  const weeks = regularWeeks(s, upTo);
  const scores = new Map<number, number[]>();
  for (const week of weeks) for (const g of weekGames(s, week)) for (const x of [g.a, g.b]) scores.set(x.rid, [...(scores.get(x.rid) ?? []), x.pts]);
  const teams = [...scores];
  const means = teams.map(([, xs]) => mean(xs));
  const mu = mean(means);
  const noise = mean(teams.map(([, xs]) => variance(xs))) / Math.max(1, weeks.length);
  const signal = Math.max(0, variance(means) - noise);
  const shrink = weeks.length < 2 || signal + noise === 0 ? 1 : signal / (signal + noise);
  const rated = teams.map(([rid], i) => ({ rid, ppg: means[i], rating: mu + shrink * (means[i] - mu) }));
  const sd = Math.sqrt(variance(rated.map((r) => r.rating))) || 1;
  return {
    weeks: weeks.length,
    shrink,
    rows: rated
      .map((r) => ({ ...r, grade: GRADES.find(([z]) => (r.rating - mu) / sd >= z)![1] }))
      .sort((a, b) => b.rating - a.rating),
  };
}

/** Final places decided so far, from the placement games of both brackets. */
export function finalPlaces(s: SeasonInput) {
  const places = new Map<number, number>();
  for (const kind of ["winners", "losers"] as const)
    for (const m of kind === "winners" ? s.winners : s.losers) {
      const p = placements(kind, m, s.owner.size);
      if (p && m.w && m.l) places.set(m.w, p.w).set(m.l, p.l);
    }
  return places;
}

/** Regular-season record, points and standings finish for every team in a season. */
export function regularSeason(s: SeasonInput) {
  const rows = new Map<number, Rec & { pf: number; pa: number; rank: number }>();
  for (const week of regularWeeks(s))
    for (const g of weekGames(s, week))
      for (const [me, opp] of [[g.a, g.b], [g.b, g.a]]) {
        const r = rows.get(me.rid) ?? { w: 0, l: 0, t: 0, pf: 0, pa: 0, rank: 0 };
        me.pts > opp.pts ? r.w++ : me.pts < opp.pts ? r.l++ : r.t++;
        r.pf += me.pts;
        r.pa += opp.pts;
        rows.set(me.rid, r);
      }
  [...rows.values()].sort((a, b) => b.w - a.w || b.t - a.t || b.pf - a.pf).forEach((r, i) => (r.rank = i + 1));
  return rows;
}

const chrono = (a: Game, b: Game) => Number(a.season) - Number(b.season) || a.week - b.week;

/** League records across every scored game, top `n` of each. */
export function recordBook(seasons: SeasonInput[], players: Players, n = 3) {
  const games = seasons.flatMap(seasonGames).sort(chrono);
  const sides = games.flatMap((g) => [{ g, me: g.a, opp: g.b }, { g, me: g.b, opp: g.a }]);
  const top = <T,>(xs: T[], score: (x: T) => number) => [...xs].sort((a, b) => score(b) - score(a)).slice(0, n);

  // Streaks run across seasons; a tie ends one.
  const owners = [...new Set(sides.map((x) => x.me.owner))];
  const allRuns = owners.flatMap((owner) =>
    runs(sides.filter((x) => x.me.owner === owner).map((x) => ({ g: x.g, diff: x.me.pts - x.opp.pts }))).map((r) => ({ owner, ...r }))
  ).sort((a, b) => chrono(a.from, b.from)); // equal streaks list oldest first, as before

  const seasonTotals = seasons
    .filter((s) => s.lastWeek >= s.playoffStart - 1)
    .flatMap((s) => [...regularSeason(s)].map(([rid, r]) => ({ season: s.season, owner: s.owner.get(rid) ?? `roster-${rid}`, ...r })));

  const playerBests = POSITIONS.map((pos) => {
    const all = seasons.flatMap((s) =>
      seasonGames(s).flatMap((g) =>
        [g.a, g.b].flatMap((side) => {
          const m = s.weeks.get(g.week)?.find((x) => x.roster_id === side.rid);
          return m ? playerWeeks(m, players).filter((p) => p.pos === pos).map((p) => ({ ...p, owner: side.owner, team: side.pts, season: g.season, week: g.week })) : [];
        })
      )
    );
    return { pos, top: top(all, (p) => p.pts) };
  }).filter((p) => p.top.length);

  return {
    games: games.length,
    points: sum(sides.map((x) => x.me.pts)),
    highest: top(sides, (x) => x.me.pts),
    lowest: top(sides, (x) => -x.me.pts),
    highLoss: top(sides.filter((x) => x.me.pts < x.opp.pts), (x) => x.me.pts),
    lowWin: top(sides.filter((x) => x.me.pts > x.opp.pts), (x) => -x.me.pts),
    blowout: top(games, margin),
    closest: top(games, (g) => -margin(g)),
    winStreak: top(allRuns.filter((r) => r.won), (r) => r.len),
    loseStreak: top(allRuns.filter((r) => !r.won), (r) => r.len),
    mostSeason: top(seasonTotals, (r) => r.pf),
    fewestSeason: top(seasonTotals, (r) => -r.pf),
    playerBests,
  };
}

export type Pair = { a: string; b: string; aw: number; bw: number; t: number; diff: number; games: Game[] };

/** Head-to-head series for every pair of managers; `diff` is a's total margin over b. */
export function series(games: Game[]) {
  const pairs = new Map<string, Pair>();
  for (const g of [...games].sort(chrono)) {
    const [x, y] = g.a.owner < g.b.owner ? [g.a, g.b] : [g.b, g.a];
    const key = `${x.owner}|${y.owner}`;
    const p = pairs.get(key) ?? { a: x.owner, b: y.owner, aw: 0, bw: 0, t: 0, diff: 0, games: [] };
    x.pts > y.pts ? p.aw++ : x.pts < y.pts ? p.bw++ : p.t++;
    p.diff += x.pts - y.pts;
    p.games.push(g);
    pairs.set(key, p);
  }
  return [...pairs.values()];
}

/** One manager's career: every season's finish plus weekly scoring extremes. */
export function managerCareer(seasons: SeasonInput[], owner: string) {
  const years = seasons
    .map((s) => {
      const rid = [...s.owner].find(([, o]) => o === owner)?.[0];
      if (rid == null) return undefined;
      const reg = regularSeason(s).get(rid);
      return { season: s.season, rid, teams: s.owner.size, reg, place: finalPlaces(s).get(rid) };
    })
    .filter((y) => !!y)
    .sort((a, b) => Number(a.season) - Number(b.season));
  const sides = seasons.flatMap(seasonGames).flatMap((g) => [{ g, me: g.a }, { g, me: g.b }]).filter((x) => x.me.owner === owner);
  const weekly = sides.map((x) => x.me.pts);
  const byPts = [...sides].sort((a, b) => b.me.pts - a.me.pts);
  const reg = years.reduce((r, y) => ({ w: r.w + (y.reg?.w ?? 0), l: r.l + (y.reg?.l ?? 0), t: r.t + (y.reg?.t ?? 0) }), { w: 0, l: 0, t: 0 });
  return {
    years,
    titles: years.filter((y) => y.place === 1).map((y) => y.season),
    lasts: years.filter((y) => y.place === y.teams).map((y) => y.season),
    reg,
    ppg: mean(weekly),
    swing: Math.sqrt(variance(weekly)),
    best: byPts[0],
    worst: byPts[byPts.length - 1],
  };
}

/** One series told from manager `me`'s side: every meeting oldest first, totals, longest run and biggest win each way. */
export function seriesFrom(p: Pair, me: string) {
  const games = p.games.map((g) => {
    const [mine, theirs] = g.a.owner === me ? [g.a, g.b] : [g.b, g.a];
    return { g, me: mine.pts, opp: theirs.pts, diff: mine.pts - theirs.pts };
  });
  // The longest run either way; ties go to the most recent run
  const run = runs(games).reduce<Run<Game> | undefined>((best, r) => (r.len >= (best?.len ?? 0) ? r : best), undefined);
  const byDiff = [...games].sort((a, b) => b.diff - a.diff);
  return {
    games,
    w: games.filter((x) => x.diff > 0).length,
    l: games.filter((x) => x.diff < 0).length,
    t: games.filter((x) => x.diff === 0).length,
    pf: sum(games.map((x) => x.me)),
    pa: sum(games.map((x) => x.opp)),
    avg: mean(games.map((x) => x.diff)),
    run,
    bigWin: byDiff[0]?.diff > 0 ? byDiff[0] : undefined,
    bigLoss: byDiff[byDiff.length - 1]?.diff < 0 ? byDiff[byDiff.length - 1] : undefined,
  };
}

/** Regular-season points per player across `seasons`, counted on whatever roster he was on (free agents score nothing here). */
export function playerPoints(seasons: SeasonInput[]) {
  const pts = new Map<string, number>();
  for (const s of seasons)
    for (const week of regularWeeks(s))
      for (const m of s.weeks.get(week) ?? [])
        for (const [id, p] of Object.entries(m.players_points ?? {})) pts.set(id, (pts.get(id) ?? 0) + p);
  return pts;
}

export const letterGrade = (z: number) => GRADES.find(([min]) => z >= min)![1];

export type DraftedPick = { pick_no: number; round: number; roster_id: number; player_id: string; pos: string };

/**
 * Grades a draft by slot within position: the Nth player taken at a position is expected to be worth what the
 * Nth-most-valuable player at that position in this draft is. Value is points scored plus `future` (dynasty
 * outlook, when given); value over expected (poe) is the gap.
 */
export function gradeDraft(picks: DraftedPick[], points: Map<string, number>, future = new Map<string, number>()) {
  const byPos = new Map<string, DraftedPick[]>();
  for (const p of [...picks].sort((a, b) => a.pick_no - b.pick_no)) byPos.set(p.pos, [...(byPos.get(p.pos) ?? []), p]);
  const worth = (id: string) => (points.get(id) ?? 0) + (future.get(id) ?? 0);
  const rows = [...byPos].flatMap(([, list]) => {
    const finish = list.map((p) => worth(p.player_id)).sort((a, b) => b - a);
    return list.map((p, i) => {
      const value = worth(p.player_id);
      const pts = points.get(p.player_id) ?? 0;
      return { ...p, pts, value, posDrafted: i + 1, posFinish: 1 + finish.filter((x) => x > value).length, expected: finish[i], poe: value - finish[i] };
    });
  });
  rows.sort((a, b) => a.pick_no - b.pick_no);

  const teams = new Map<number, typeof rows>();
  for (const r of rows) teams.set(r.roster_id, [...(teams.get(r.roster_id) ?? []), r]);
  const totals = [...teams].map(([rid, list]) => ({ rid, picks: list, poe: sum(list.map((r) => r.poe)), pts: sum(list.map((r) => r.pts)) }));
  const mu = mean(totals.map((t) => t.poe));
  const sd = Math.sqrt(variance(totals.map((t) => t.poe))) || 1;
  return {
    rows,
    teams: totals
      .map((t) => {
        const byPoe = [...t.picks].sort((a, b) => b.poe - a.poe);
        return { ...t, grade: letterGrade((t.poe - mu) / sd), best: byPoe[0], worst: byPoe[byPoe.length - 1] };
      })
      .sort((a, b) => b.poe - a.poe),
  };
}
