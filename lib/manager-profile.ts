// A manager's full file for Meet the Managers: the numbers, how the weeks go, the all-time team and a written brief.
// Pure (no React, no fetch) so it runs under `node --test`.
import { ordinal } from "./format.ts";
import type { Players } from "./sleeper";
import { allPlay, eligible, managerCareer, regularSeason, seasonGames, series, seriesFrom, type Game, type SeasonInput } from "./stats.ts";

export const CLOSE = 10; // a one-score game
export const BLOWOUT = 40;

type WL = { w: number; l: number; t: number };
const tally = (xs: { me: number; opp: number }[]): WL => ({
  w: xs.filter((x) => x.me > x.opp).length,
  l: xs.filter((x) => x.me < x.opp).length,
  t: xs.filter((x) => x.me === x.opp).length,
});
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const chrono = (a: Game, b: Game) => Number(a.season) - Number(b.season) || a.week - b.week;

export type Profile = ReturnType<typeof managerProfile>;

export function managerProfile(seasons: SeasonInput[], owner: string, players: Players) {
  const career = managerCareer(seasons, owner);
  const games = seasons.flatMap(seasonGames).sort(chrono);
  const mine = games
    .filter((g) => g.a.owner === owner || g.b.owner === owner)
    .map((g) => {
      const [me, opp] = g.a.owner === owner ? [g.a, g.b] : [g.b, g.a];
      return { g, me: me.pts, opp: opp.pts, oppOwner: opp.owner, margin: Math.abs(me.pts - opp.pts) };
    });
  const regular = mine.filter((x) => !x.g.tag);
  const playoffs = mine.filter((x) => x.g.tag === "winners");

  // Points a week ranked against every current manager
  const ppgOf = (o: string) => avg(games.flatMap((g) => [g.a, g.b]).filter((s) => s.owner === o).map((s) => s.pts));
  const current = [...(seasons[0]?.owner.values() ?? [])];
  const ppgRank = 1 + current.filter((o) => o !== owner && ppgOf(o) > career.ppg).length;

  // Longest runs; a tie ends one
  let run = { won: true, len: 0 };
  let best = { win: undefined as { len: number; to: Game } | undefined, loss: undefined as { len: number; to: Game } | undefined };
  for (const x of mine) {
    if (x.me === x.opp) run = { won: true, len: 0 };
    else {
      const won = x.me > x.opp;
      run = run.won === won && run.len ? { won, len: run.len + 1 } : { won, len: 1 };
      const key = won ? "win" : "loss";
      if (run.len >= (best[key]?.len ?? 0)) best = { ...best, [key]: { len: run.len, to: x.g } };
    }
  }

  // Rivals: the best and worst series with at least 2 meetings
  const rivals = series(games)
    .filter((p) => p.a === owner || p.b === owner)
    .map((p) => {
      const s = seriesFrom(p, owner);
      return { owner: p.a === owner ? p.b : p.a, w: s.w, l: s.l, t: s.t, n: s.games.length };
    })
    .filter((r) => r.n >= 2);
  const owns = [...rivals].filter((r) => r.w > r.l).sort((a, b) => b.w - b.l - (a.w - a.l) || b.n - a.n)[0];
  const ownedBy = [...rivals].filter((r) => r.l > r.w).sort((a, b) => b.l - b.w - (a.l - a.w) || b.n - a.n)[0];

  // Schedule luck: real regular-season wins minus what the all-play record says an average schedule would give
  let luck = 0;
  for (const s of seasons) {
    const rid = [...s.owner].find(([, o]) => o === owner)?.[0];
    if (rid == null) continue;
    const ap = allPlay(s).get(rid);
    const reg = regularSeason(s).get(rid);
    if (!ap || !reg) continue;
    const played = reg.w + reg.l + reg.t;
    luck += reg.w - (ap.w / Math.max(1, ap.w + ap.l + ap.t)) * played;
  }

  return {
    career,
    games: mine.length,
    winPct: regular.length ? (tally(regular).w + tally(regular).t / 2) / regular.length : 0,
    ppgRank,
    managers: current.length,
    podiums: career.years.filter((y) => y.place && y.place <= 3),
    playoffs: { ...tally(playoffs), ppg: avg(playoffs.map((x) => x.me)), regPpg: avg(regular.map((x) => x.me)) },
    close: tally(mine.filter((x) => x.margin < CLOSE)),
    blowouts: tally(mine.filter((x) => x.margin >= BLOWOUT)),
    streaks: best,
    owns,
    ownedBy,
    luck,
    allTime: allTimeTeam(seasons, owner, players),
  };
}

export type AllTimeRow = { slot: string; id: string; pos: string; season: string; pts: number; starts: number };

/** The best single season each starting spot ever gave this manager: points scored in their lineup, one player once. */
export function allTimeTeam(seasons: SeasonInput[], owner: string, players: Players): AllTimeRow[] {
  const seasonsOf = new Map<string, { id: string; pos: string; season: string; pts: number; starts: number }>();
  for (const s of seasons) {
    const rid = [...s.owner].find(([, o]) => o === owner)?.[0];
    if (rid == null) continue;
    for (const [, list] of s.weeks) {
      const m = list.find((x) => x.roster_id === rid);
      (m?.starters ?? []).forEach((id, i) => {
        if (id === "0") return;
        const key = `${id}|${s.season}`;
        const row = seasonsOf.get(key) ?? { id, pos: players[id]?.p ?? "?", season: s.season, pts: 0, starts: 0 };
        row.pts += m!.starters_points?.[i] ?? 0;
        row.starts++;
        seasonsOf.set(key, row);
      });
    }
  }
  const slots = seasons[0]?.slots ?? [];
  const pool = [...seasonsOf.values()].sort((a, b) => b.pts - a.pts);
  const used = new Set<string>();
  const out: (AllTimeRow | undefined)[] = slots.map(() => undefined);
  // Fill the tightest slots first so a flex doesn't take the only tight end
  const order = slots.map((slot, i) => ({ slot, i })).sort((a, b) => eligible(a.slot).length - eligible(b.slot).length);
  for (const { slot, i } of order) {
    const p = pool.find((x) => !used.has(x.id) && eligible(slot).includes(x.pos));
    if (!p) continue;
    used.add(p.id);
    out[i] = { slot, ...p };
  }
  return out.filter((x): x is AllTimeRow => !!x);
}

const pick = <T,>(xs: T[], seed: string) => xs[[...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % xs.length];
const rec = (r: WL) => `${r.w}–${r.l}${r.t ? `–${r.t}` : ""}`;
const PLACE = (p: number, teams: number) => (p === 1 ? "champion" : p === 2 ? "runner-up" : p === teams ? "dead last" : `${ordinal(p)}`);

/**
 * The written brief, from the numbers, until someone writes a real one: the résumé, how they score, then the most
 * telling of close games, rivals and luck. Seeded by owner so it doesn't change between visits.
 */
export function autoBrief(p: Profile, name: string, who: (owner: string) => string, owner: string): string {
  const c = p.career;
  const done = c.years.filter((y) => y.place);
  const out: string[] = [];

  if (c.titles.length) out.push(`${c.titles.length > 1 ? `${c.titles.length}-time` : `The ${c.titles[0]}`} champion${c.titles.length > 1 ? ` (${c.titles.join(", ")})` : ""}, and the league will hear about it.`);
  else if (p.podiums.length) out.push(`${p.podiums.map((y) => `${PLACE(y.place!, y.teams)} in ${y.season}`).join(", ").replace(/^./, (x) => x.toUpperCase())}. Close enough to see the trophy, not close enough to touch it.`);
  else if (done.length && !c.lasts.length) out.push(pick([`Still hunting for a first trip to the podium.`, `No hardware yet. The cabinet is dusted and waiting.`], owner));
  if (c.lasts.length) out.push(`Finished dead last in ${c.lasts.join(" and ")}, which nobody has forgotten.`);

  const top = p.ppgRank <= 3, bottom = p.ppgRank > p.managers - 3;
  out.push(
    `${name} scores ${c.ppg.toFixed(1)} a week, ${ordinal(p.ppgRank)} in the league${top ? ", which is the hard part done" : bottom ? ", which explains a few things" : ""}.`
  );

  const extras: [number, string][] = [];
  const closeN = p.close.w + p.close.l;
  if (closeN >= 3) {
    const tilt = (p.close.w - p.close.l) / closeN;
    extras.push([Math.abs(tilt) * closeN, tilt > 0 ? `Ice in the veins: ${rec(p.close)} in games decided by under ${CLOSE}.` : tilt < 0 ? `Can't buy a close one: ${rec(p.close)} in games decided by under ${CLOSE}.` : `Dead even, ${rec(p.close)}, in games decided by under ${CLOSE}.`]);
  }
  if (p.owns && p.owns.w - p.owns.l >= 2) extras.push([p.owns.w - p.owns.l, `Has ${who(p.owns.owner)}'s number, ${rec(p.owns)}.`]);
  if (p.ownedBy && p.ownedBy.l - p.ownedBy.w >= 2) extras.push([p.ownedBy.l - p.ownedBy.w, `Cannot solve ${who(p.ownedBy.owner)}: ${rec({ w: p.ownedBy.w, l: p.ownedBy.l, t: p.ownedBy.t })}.`]);
  if (Math.abs(p.luck) >= 1)
    extras.push([Math.abs(p.luck) * 1.5, p.luck > 0 ? `The schedule has been kind: about ${p.luck.toFixed(1)} more wins than the points deserved.` : `The schedule has been cruel: about ${(-p.luck).toFixed(1)} fewer wins than the points deserved.`]);
  out.push(...extras.sort((a, b) => b[0] - a[0]).slice(0, 2).map(([, s]) => s));
  return out.join(" ");
}
