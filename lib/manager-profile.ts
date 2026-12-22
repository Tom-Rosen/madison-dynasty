// A manager's full file for Meet the Managers: the numbers, how the weeks go, the all-time team and a written brief.
// Pure (no React, no fetch) so it runs under `node --test`.
import { ordinal, seeded, wl } from "./format.ts";
import type { TradeGrade } from "./moves.ts";
import type { Players, Transaction } from "./sleeper";
import { eligible, luck as luckOf, managerCareer, playerPoints, runs, seasonGames, series, seriesFrom, type Game, type SeasonInput } from "./stats.ts";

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

  // Longest runs each way (a tie ends one); equal runs go to the most recent
  const all = runs(mine.map((x) => ({ g: x.g, diff: x.me - x.opp })));
  const longest = (won: boolean) => all.filter((r) => r.won === won).reduce<(typeof all)[number] | undefined>((b, r) => (r.len >= (b?.len ?? 0) ? r : b), undefined);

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

  // Schedule luck, summed over every season they played
  const luck = career.years.reduce((sum, y) => sum + (luckOf(seasons.find((s) => s.season === y.season)!).get(y.rid)?.luck ?? 0), 0);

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
    streaks: { win: longest(true), loss: longest(false) },
    owns,
    ownedBy,
    luck,
    allTime: allTimeTeam(seasons, owner, players),
  };
}

/**
 * This season's trading and waiver habits for one team: how many trades and with whom, the best and worst by
 * grade (value received minus value sent, each only when it really was a win or a loss), and pickups.
 */
export function tradeSummary(rid: number, txs: Transaction[], grades?: Map<string, TradeGrade>) {
  const trades = txs.filter((t) => t.type === "trade" && t.roster_ids.includes(rid));
  const partners = new Map<number, number>();
  for (const t of trades) for (const r of t.roster_ids) if (r !== rid) partners.set(r, (partners.get(r) ?? 0) + 1);
  const graded = trades
    .flatMap((t) => {
      const side = grades?.get(t.transaction_id)?.sides.find((s) => s.rid === rid);
      if (!side) return [];
      // Who sent what this team got; in a three-team deal that isn't simply "the other team"
      const senders = [...new Set(side.assets.map((a) => a.by).filter((b): b is number => b != null && b !== rid))];
      return [{ t, side, net: side.value - side.cost, from: senders.length ? senders : t.roster_ids.filter((r) => r !== rid) }];
    })
    .sort((a, b) => b.net - a.net);
  const best = graded[0], worst = graded[graded.length - 1];
  return {
    count: trades.length,
    partners,
    topPartner: [...partners].sort((a, b) => b[1] - a[1])[0],
    best: best && best.net > 0 ? best : undefined,
    worst: worst && worst.net < 0 ? worst : undefined,
    adds: txs.filter((t) => (t.type === "waiver" || t.type === "free_agent") && Object.values(t.adds ?? {}).includes(rid)).length,
  };
}

/** The players on `roster` who have been with this team longest: first seen in its lineup data, earliest first, then by points. */
export function longestHeld(seasons: SeasonInput[], rid: number, roster: string[], n = 3) {
  const first = new Map<string, { season: string; week: number }>();
  const owner = seasons[0]?.owner.get(rid);
  for (const s of [...seasons].sort((a, b) => Number(a.season) - Number(b.season))) {
    const r = [...s.owner].find(([, o]) => o === owner)?.[0];
    for (const [week, list] of [...s.weeks].sort((a, b) => a[0] - b[0]))
      for (const id of list.find((m) => m.roster_id === r)?.players ?? []) if (!first.has(id)) first.set(id, { season: s.season, week });
  }
  const pts = playerPoints(seasons);
  const at = (id: string) => first.get(id)!;
  return roster
    .filter((id) => first.has(id))
    .sort((a, b) => Number(at(a).season) - Number(at(b).season) || at(a).week - at(b).week || (pts.get(b) ?? 0) - (pts.get(a) ?? 0))
    .slice(0, n)
    .map((id) => ({ id, since: at(id) }));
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

const PLACE = (p: number, teams: number) => (p === 1 ? "champion" : p === 2 ? "runner-up" : p === teams ? "dead last" : `${ordinal(p)}`);

/**
 * The written brief, from the numbers, until someone writes a real one: the résumé, how they score, then the most
 * telling of close games, rivals and luck. Seeded by owner so it doesn't change between visits.
 */
export function autoBrief(p: Profile, name: string, who: (owner: string) => string, owner: string): string {
  // An expansion team with no games yet: nothing to rank, so don't call 0.0 a week "1st in the league"
  if (!p.games) return `${name} is new to the league. The file fills in once the games start.`;
  const c = p.career;
  const done = c.years.filter((y) => y.place);
  const out: string[] = [];

  if (c.titles.length) out.push(`${c.titles.length > 1 ? `${c.titles.length}-time` : `The ${c.titles[0]}`} champion${c.titles.length > 1 ? ` (${c.titles.join(", ")})` : ""}, and the league will hear about it.`);
  else if (p.podiums.length) out.push(`${p.podiums.map((y) => `${PLACE(y.place!, y.teams)} in ${y.season}`).join(", ").replace(/^./, (x) => x.toUpperCase())}. Close enough to see the trophy, not close enough to touch it.`);
  else if (done.length && !c.lasts.length) out.push(seeded([`Still hunting for a first trip to the podium.`, `No hardware yet. The cabinet is dusted and waiting.`], owner));
  if (c.lasts.length) out.push(`Finished dead last in ${c.lasts.join(" and ")}, which nobody has forgotten.`);

  const top = p.ppgRank <= 3, bottom = p.ppgRank > p.managers - 3;
  out.push(
    `${name} scores ${c.ppg.toFixed(1)} a week, ${ordinal(p.ppgRank)} in the league${top ? ", which is the hard part done" : bottom ? ", which explains a few things" : ""}.`
  );

  const extras: [number, string][] = [];
  const closeN = p.close.w + p.close.l;
  if (closeN >= 3) {
    const tilt = (p.close.w - p.close.l) / closeN;
    extras.push([Math.abs(tilt) * closeN, tilt > 0 ? `Ice in the veins: ${wl(p.close)} in games decided by under ${CLOSE}.` : tilt < 0 ? `Can't buy a close one: ${wl(p.close)} in games decided by under ${CLOSE}.` : `Dead even, ${wl(p.close)}, in games decided by under ${CLOSE}.`]);
  }
  if (p.owns && p.owns.w - p.owns.l >= 2) extras.push([p.owns.w - p.owns.l, `Has ${who(p.owns.owner)}'s number, ${wl(p.owns)}.`]);
  if (p.ownedBy && p.ownedBy.l - p.ownedBy.w >= 2) extras.push([p.ownedBy.l - p.ownedBy.w, `Cannot solve ${who(p.ownedBy.owner)}: ${wl({ w: p.ownedBy.w, l: p.ownedBy.l, t: p.ownedBy.t })}.`]);
  if (Math.abs(p.luck) >= 1)
    extras.push([Math.abs(p.luck) * 1.5, p.luck > 0 ? `The schedule has been kind: about ${p.luck.toFixed(1)} more wins than the points deserved.` : `The schedule has been cruel: about ${(-p.luck).toFixed(1)} fewer wins than the points deserved.`]);
  out.push(...extras.sort((a, b) => b[0] - a[0]).slice(0, 2).map(([, s]) => s));
  return out.join(" ");
}
