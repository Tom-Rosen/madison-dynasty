// The Badger Bowl: the league's championship game, numbered from the first season on Sleeper.
// Pure (no React, no fetch) so it runs under `node --test`.
import { roundWeek } from "./bracket.ts";
import { eligible, regularSeason, weekGames, type SeasonInput } from "./stats.ts";
import type { Matchup, Players } from "./sleeper";

export type BowlPlayer = { id: string; pos: string; pts: number; slot?: string };
export type BowlSide = {
  rid: number;
  pts: number;
  seed: number;
  rec: { w: number; l: number; t: number };
  starters: BowlPlayer[];
  bench: BowlPlayer[];
};
export type Bowl = {
  season: string;
  week: number;
  winner: BowlSide;
  loser: BowlSide;
  margin: number;
  meetings: { week: number; winner: number; pts: [number, number] }[]; // regular season, winner's score first
  mvp: BowlPlayer;
  loserBest?: BowlPlayer;
  blunder?: { benched: BowlPlayer; started: BowlPlayer; gap: number }; // the loser's costliest bench call
};

/** One team's lineup for a week: starters in slot order (empty slots dropped) and the bench, best first. */
export function lineup(m: Matchup | undefined, slots: string[], players: Players) {
  const starters: BowlPlayer[] = (m?.starters ?? [])
    .map((id, i) => ({ id, slot: slots[i], pos: players[id]?.p ?? "?", pts: m?.starters_points?.[i] ?? 0 }))
    .filter((p) => p.id !== "0");
  const on = new Set(starters.map((p) => p.id));
  const bench = (m?.players ?? [])
    .filter((id) => !on.has(id))
    .map((id) => ({ id, pos: players[id]?.p ?? "?", pts: m?.players_points?.[id] ?? 0 }))
    .sort((a, b) => b.pts - a.pts);
  return { pts: m?.points ?? starters.reduce((t, p) => t + p.pts, 0), starters, bench };
}

/** The season's championship game, once it's been decided; undefined before that. */
export function badgerBowl(s: SeasonInput, players: Players): Bowl | undefined {
  const final = s.winners.find((m) => m.p === 1 && m.w && m.l);
  if (!final) return undefined;
  const week = roundWeek(final.r, s.playoffStart);
  const list = s.weeks.get(week) ?? [];
  const reg = regularSeason(s);

  const side = (rid: number): BowlSide => {
    const r = reg.get(rid);
    return { rid, seed: r?.rank ?? 0, rec: { w: r?.w ?? 0, l: r?.l ?? 0, t: r?.t ?? 0 }, ...lineup(list.find((x) => x.roster_id === rid), s.slots, players) };
  };
  const winner = side(final.w!);
  const loser = side(final.l!);

  const meetings = Array.from({ length: Math.min(s.lastWeek, s.playoffStart - 1) }, (_, i) => i + 1).flatMap((wk) =>
    weekGames(s, wk)
      .filter((g) => new Set([g.a.rid, g.b.rid, winner.rid, loser.rid]).size === 2)
      .map((g) => {
        const [hi, lo] = g.a.pts >= g.b.pts ? [g.a, g.b] : [g.b, g.a];
        return { week: wk, winner: hi.rid, pts: [hi.pts, lo.pts] as [number, number] };
      })
  );

  const top = (xs: BowlPlayer[]) => [...xs].sort((a, b) => b.pts - a.pts)[0];
  // The loser's worst start/sit call: a benched player who outscored a starter at a position he could have played
  let blunder: Bowl["blunder"];
  for (const st of loser.starters)
    for (const b of loser.bench) {
      if (eligible(st.slot!).includes(b.pos) && b.pts - st.pts > (blunder?.gap ?? 0)) blunder = { benched: b, started: st, gap: b.pts - st.pts };
    }

  return { season: s.season, week, winner, loser, margin: winner.pts - loser.pts, meetings, mvp: top(winner.starters), loserBest: top(loser.starters), blunder };
}

export function roman(n: number) {
  const table: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let out = "";
  for (const [v, s] of table) while (n >= v) (out += s), (n -= v);
  return out;
}

const pick = <T,>(xs: T[], seed: string) => xs[[...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % xs.length];
const f1 = (n: number) => n.toFixed(1);
const rec = (r: BowlSide["rec"]) => `${r.w}–${r.l}${r.t ? `–${r.t}` : ""}`;
const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;

/**
 * A short write-up of the game in the league's voice, built only from the box score: the matchup, the season series,
 * the result, the MVP and the loser's best (or most painful) moment. Picked by season so it reads the same every visit.
 */
export function bowlStory(b: Bowl, number: number, team: (rid: number) => string, player: (id: string) => string): string[] {
  const W = team(b.winner.rid), L = team(b.loser.rid);
  const title = `Badger Bowl ${roman(number)}`;
  const upset = b.winner.seed > b.loser.seed;

  const series = b.meetings.length
    ? b.meetings.every((m) => m.winner === b.winner.rid)
      ? ` ${W} had already beaten them ${b.meetings.length === 1 ? "once" : `${b.meetings.length} times`} in the regular season.`
      : b.meetings.every((m) => m.winner === b.loser.rid)
        ? ` ${L} had won ${b.meetings.length === 1 ? "their regular-season meeting" : `all ${b.meetings.length} regular-season meetings`}, which made this one sting.`
        : " They split their regular-season meetings, so this was the rubber match."
    : "";
  const intro = `${title} put the ${ord(b.winner.seed)} seed, ${W} (${rec(b.winner.rec)}), against the ${ord(b.loser.seed)} seed, ${L} (${rec(b.loser.rec)}).${series}`;

  const score = `${f1(b.winner.pts)}–${f1(b.loser.pts)}`;
  const gap = f1(Number(f1(b.winner.pts)) - Number(f1(b.loser.pts))); // from the scores as shown, so the numbers add up
  const result =
    b.margin < 5
      ? pick([`It came down to the wire: ${W} won ${score}.`, `A nail-biter. ${W} survived ${score}, and nobody's blood pressure has recovered.`], b.season)
      : b.margin < 20
        ? pick([`${W} took it ${score}, close enough to argue about but not close enough to change.`, `${W} won ${score}. Never a blowout, never really in doubt.`], b.season)
        : pick([`It wasn't close. ${W} won ${score}, a ${gap}-point statement.`, `${W} rolled, ${score}. ${L} was out of it by Sunday dinner.`], b.season);
  const underdog = upset ? ` The lower seed took the trophy, so the regular season meant exactly nothing.` : "";

  const share = b.winner.pts ? Math.round((b.mvp.pts / b.winner.pts) * 100) : 0;
  const mvp = `MVP: ${player(b.mvp.id)} (${b.mvp.pos}) with ${f1(b.mvp.pts)} points${share >= 25 ? `, ${share}% of ${W}'s total` : ", the best day on a deep winning lineup"}.`;

  const rue = b.blunder && b.blunder.gap >= 5 && b.blunder.gap > b.margin
    ? ` The one that'll keep ${L} up at night: ${player(b.blunder.benched.id)} scored ${f1(b.blunder.benched.pts)} on the bench while ${player(b.blunder.started.id)} put up ${f1(b.blunder.started.pts)} in the lineup. That alone was the margin.`
    : b.blunder && b.blunder.gap >= 5
      ? ` ${L} also left ${f1(b.blunder.gap)} points on the bench with ${player(b.blunder.benched.id)}, not that it would have mattered.`
      : "";
  const lost = b.loserBest ? `For ${L}, ${player(b.loserBest.id)} led the way with ${f1(b.loserBest.pts)}.${rue}` : rue.trim();

  return [intro, result + underdog, mvp, lost].filter(Boolean);
}

export type GameStats = Record<string, number | undefined>;

/** A box-score line for one player's game, e.g. "23/35, 289 yds, 2 TD, 1 INT · 7 car, 27 yds". */
export function statLine(pos: string, s: GameStats | undefined): string {
  if (!s || !s.gp) return pos === "DEF" ? "" : "Did not play";
  const n = (k: string) => Math.round(s[k] ?? 0);
  const td = (k: string) => (n(k) ? `${n(k)} TD` : "");
  const join = (...xs: string[]) => xs.filter(Boolean).join(", ");
  const pass = n("pass_att") ? join(`${n("pass_cmp")}/${n("pass_att")}`, `${n("pass_yd")} yds`, td("pass_td"), n("pass_int") ? `${n("pass_int")} INT` : "") : "";
  const rush = n("rush_att") ? join(`${n("rush_att")} car`, `${n("rush_yd")} yds`, td("rush_td")) : "";
  const rec = n("rec_tgt") || n("rec") ? join(`${n("rec")}/${n("rec_tgt")} rec`, `${n("rec_yd")} yds`, td("rec_td")) : "";
  const fum = n("fum_lost") ? `${n("fum_lost")} fum lost` : "";
  if (pos === "K") return join(`${n("fgm")}/${n("fga")} FG`, n("fgm_lng") ? `long ${n("fgm_lng")}` : "", `${n("xpm")}/${n("xpa")} XP`);
  if (pos === "DEF")
    return join(`${n("pts_allow")} pts allowed`, n("sack") ? `${n("sack")} sack${n("sack") > 1 ? "s" : ""}` : "", n("int") ? `${n("int")} INT` : "", n("fum_rec") ? `${n("fum_rec")} fum rec` : "", td("def_td"));
  // Lead with what the position is paid to do; tack on the rest only if it moved the needle
  const parts = pos === "QB" ? [pass, n("rush_yd") >= 10 || n("rush_td") ? rush : ""] : pos === "RB" ? [rush, rec] : [rec, n("rush_yd") >= 10 || n("rush_td") ? rush : ""];
  return [...parts, fum].filter(Boolean).join(" · ") || "No touches";
}
