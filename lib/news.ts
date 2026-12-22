// Headlines for the News tab, written straight from league data. Pure (no React, no fetch) so it runs under `node --test`.
import { fmtMargin, fmtPts, inSentence, ordinal } from "./format.ts";
import { badgerBowl } from "./badger-bowl.ts";
import { form, outlook, tradeLine, type TradeGrade } from "./moves.ts";
import { luck as luckOf, margin, runs, seasonGames, weekReport, type Game, type SeasonInput } from "./stats.ts";
import type { DraftPick, Players, Transaction } from "./sleeper";

export type Headline = { key: string; tag: string; title: string; body: string; href?: string };
export type GradedMoves = {
  trades: { t: Transaction; g: TradeGrade }[];
  pickups: { t: Transaction; rid: number; started: number }[];
};

/** How many top or bottom all-time scores count as "record watch" news. */
const RECORD_RANK = 5;
/** Win or loss streaks shorter than this aren't news. */
const STREAK_MIN = 3;
const DAY = 24 * 60 * 60 * 1000;
/** Trades this recent each get their own story (up to MAX_TRADES); otherwise only the latest one does. */
const TRADE_DAYS = 14;
const MAX_TRADES = 3;
/** Adds and drops this recent can make the wire story. */
const WIRE_DAYS = 7;
/**
 * Dynasty value (lib/moves outlook) a player needs before adding or cutting him is news. Any young free agent gets
 * about 60 from the youth floor, so this keeps the usual taxi-squad churn out.
 */
const NOTABLE = 100;

const dated = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" });

const winner = (g: Game) => (g.a.pts >= g.b.pts ? [g.a, g.b] : [g.b, g.a]);

/** The current run of wins or losses for every team this season, a tie ending it. */
export function streaks(season: SeasonInput) {
  const games = seasonGames(season).sort((x, y) => x.week - y.week);
  const out = new Map<number, { won: boolean; len: number }>();
  for (const rid of season.owner.keys()) {
    const mine = games.flatMap((g) => (g.a.rid === rid ? [{ g, diff: g.a.pts - g.b.pts }] : g.b.rid === rid ? [{ g, diff: g.b.pts - g.a.pts }] : []));
    const last = runs(mine).at(-1);
    // Only a run still going counts: one that a tie or the latest game ended isn't current
    if (last && last.to === mine.at(-1)?.g) out.set(rid, { won: last.won, len: last.len });
  }
  return out;
}

/**
 * The News tab's stories, most important first: last week's recap, record-book scores, streaks, luck, the
 * season's most lopsided trade, recent trades, notable adds and cuts, the best pickup and, before kickoff, the
 * rookie draft and the defending champion. A story only appears when the data backs it, so the offseason
 * (no games, only moves) still has news whenever something of note happens.
 */
export function headlines(
  season: SeasonInput,
  all: SeasonInput[],
  players: Players,
  teamName: (rid: number) => string,
  moves?: GradedMoves,
  draft?: { status: string; picks: DraftPick[] },
  now = Date.now()
): Headline[] {
  const N = (rid: number) => inSentence(teamName(rid));
  const out: Headline[] = [];
  const week = season.lastWeek;
  const rep = week ? weekReport(season, week, players) : undefined;

  if (rep) {
    const [bw, bl] = winner(rep.blowout);
    const [cw, cl] = winner(rep.closest);
    out.push({
      key: "week",
      tag: `Week ${week}${rep.playoffs ? " · playoffs" : ""}`,
      title: `${N(rep.high.rid)} drops ${fmtPts(rep.high.pts)}`,
      body:
        `Biggest blowout: ${N(bw.rid)} over ${N(bl.rid)} by ${fmtMargin(margin(rep.blowout))}. ` +
        (rep.closest !== rep.blowout ? `Closest call: ${N(cw.rid)} edged ${N(cl.rid)} by ${fmtMargin(margin(rep.closest))}. ` : "") +
        `Low score: ${N(rep.low.rid)} with ${fmtPts(rep.low.pts)}.`,
      href: "/seasons/",
    });

    // Where this week's best and worst scores land among every score since the league moved to Sleeper
    const scores = all.flatMap(seasonGames).flatMap((g) => [g.a.pts, g.b.pts]);
    const since = all[all.length - 1]?.season;
    const highRank = 1 + scores.filter((p) => p > rep.high.pts).length;
    const lowRank = 1 + scores.filter((p) => p < rep.low.pts).length;
    if (highRank <= RECORD_RANK)
      out.push({
        key: "record-high",
        tag: "Record watch",
        title: highRank === 1 ? "A new league record" : `The ${ordinal(highRank)}-best score in league history`,
        body: `${N(rep.high.rid)}’s ${fmtPts(rep.high.pts)} in week ${week} ${highRank === 1 ? "tops" : "ranks among"} all ${scores.length} scores since ${since}.`,
        href: "/history/",
      });
    if (lowRank <= RECORD_RANK)
      out.push({
        key: "record-low",
        tag: "Record watch",
        title: lowRank === 1 ? "The worst score in league history" : `The ${ordinal(lowRank)}-worst score in league history`,
        body: `${N(rep.low.rid)} put up ${fmtPts(rep.low.pts)} in week ${week}. It’s in the record book now, forever.`,
        href: "/history/",
      });
  }

  const runs = [...streaks(season)];
  const hot = runs.filter(([, r]) => r.won && r.len >= STREAK_MIN).sort((a, b) => b[1].len - a[1].len)[0];
  const cold = runs.filter(([, r]) => !r.won && r.len >= STREAK_MIN).sort((a, b) => b[1].len - a[1].len)[0];
  if (hot || cold) {
    const coldLine = cold && `${N(cold[0])} has lost ${cold[1].len} in a row.`;
    out.push({
      key: "streaks",
      tag: "Streaks",
      title: hot ? `${N(hot[0])} has won ${hot[1].len} straight` : `${N(cold![0])} can’t buy a win`,
      body: hot ? (coldLine ? `At the other end, ${coldLine}` : "Nobody else is on a run worth mentioning.") : coldLine!,
      href: `/team/${(hot ?? cold)![0]}/`,
    });
  }

  // Luck: real wins minus the wins a team's scores earn against the whole league every week (all-play)
  const luck = [...luckOf(season)].map(([rid, x]) => ({ rid, ...x }));
  if (luck.length && luck[0].games >= 3) {
    luck.sort((a, b) => b.luck - a.luck);
    const [lucky, cursed] = [luck[0], luck[luck.length - 1]];
    if (lucky.luck >= 1 || cursed.luck <= -1)
      out.push({
        key: "luck",
        tag: "Luck report",
        title: `${N(lucky.rid)} keeps getting away with it`,
        body:
          `${N(lucky.rid)} is ${lucky.r.w}–${lucky.r.l}, about ${lucky.luck.toFixed(1)} wins better than their scores deserve. ` +
          `${N(cursed.rid)} is ${cursed.r.w}–${cursed.r.l}, ${Math.abs(cursed.luck).toFixed(1)} wins worse; with an average schedule they’d be about ` +
          `${Math.round(cursed.fair)}–${cursed.games - Math.round(cursed.fair)}.`,
        href: "/seasons/",
      });
  }

  if (moves) {
    const graded = moves.trades.filter(({ g }) => g.winner && g.loser);
    const heist = [...graded].sort((a, b) => b.g.winner!.ratio - a.g.winner!.ratio)[0];
    if (heist && heist.g.winner!.tier!.grade.startsWith("A")) {
      const { winner: w, loser: l } = heist.g;
      out.push({
        key: "heist",
        tag: "Heist of the season",
        title: `${N(w!.rid)} ${w!.tier!.grade === "A+" ? "robbed" : "outfoxed"} ${N(l!.rid)}`,
        body: `Counting points since and what’s still to come, the ${dated(heist.t.created)} deal is worth ${fmtPts(w!.value)} to ${N(w!.rid)} and ${fmtPts(l!.value)} to ${N(l!.rid)}.`,
        href: "/transactions/",
      });
    }
    // Every trade from the last two weeks, or failing that the latest one
    const deals = [...moves.trades].sort((a, b) => b.t.created - a.t.created).filter((x) => x !== heist);
    const recent = deals.filter((x) => now - x.t.created < TRADE_DAYS * DAY).slice(0, MAX_TRADES);
    for (const x of recent.length ? recent : deals.slice(0, 1)) {
      const [a, b] = x.t.roster_ids;
      out.push({
        key: `trade-${x.t.transaction_id}`,
        tag: `Trade · ${dated(x.t.created)}`,
        title: `${N(a)} and ${N(b)} make a trade`,
        body: tradeLine(x.g, x.t.transaction_id, N),
        href: "/transactions/",
      });
    }

    // Notable adds and cuts this week, ranked by the dynasty value the trade grades use
    const rate = form(season.weeks, all.find((s) => Number(s.season) === Number(season.season) - 1)?.weeks);
    const wire = moves.pickups
      .filter((p) => now - p.t.created < WIRE_DAYS * DAY)
      .flatMap(({ t }) => [
        ...Object.entries(t.adds ?? {}).map(([id, rid]) => ({ id, rid, cut: false, t })),
        ...Object.entries(t.drops ?? {}).map(([id, rid]) => ({ id, rid, cut: true, t })),
      ])
      // Defenses never age, so their value runs high; kickers and defenses aren't news either way
      .filter((m) => !["K", "DEF"].includes(players[m.id]?.p ?? ""))
      .map((m) => ({ ...m, value: outlook(m.id, players, rate) }))
      .filter((m) => m.value >= NOTABLE)
      .sort((a, b) => b.value - a.value);
    if (wire.length) {
      const say = (m: (typeof wire)[number]) => `${N(m.rid)} ${m.cut ? "cut" : "picked up"} ${players[m.id]?.n ?? "somebody"} (${players[m.id]?.p ?? "?"}) on ${dated(m.t.created)}`;
      const [top, ...more] = wire;
      const name = players[top.id]?.n ?? "somebody";
      out.push({
        key: "wire",
        tag: "On the wire",
        title: top.cut ? `${N(top.rid)} cuts ${name}` : `${N(top.rid)} scoops up ${name}`,
        body: `${say(top)}.` + (more.length ? ` Also of note: ${more.slice(0, 2).map(say).join("; ")}.` : ""),
        href: "/transactions/",
      });
    }
    // Kickers and defenses top the raw list every year; the best skill-position add is the better story.
    const pickup = moves.pickups
      .map((p) => ({ ...p, id: Object.keys(p.t.adds ?? {})[0] }))
      .filter((p) => p.id && !["K", "DEF"].includes(players[p.id]?.p ?? ""))
      .sort((a, b) => b.started - a.started)[0];
    if (pickup && pickup.started > 0) {
      const bid = pickup.t.type === "waiver" ? pickup.t.settings?.waiver_bid : undefined;
      out.push({
        key: "pickup",
        tag: "Pickup of the year",
        title: `${N(pickup.rid)} found ${players[pickup.id]?.n ?? "a gem"} on the wire`,
        body: `Grabbed in week ${pickup.t.leg}${bid != null ? ` for $${bid}` : " as a free agent"}, and ${fmtPts(pickup.started)} points in the lineup since.`,
        href: "/transactions/",
      });
    }
  }

  // Before kickoff there are no games to write about, so the draft and last season's champion fill in
  if (!week) {
    if (draft?.status === "complete" && draft.picks.length) {
      const [first, second] = [...draft.picks].sort((a, b) => a.pick_no - b.pick_no);
      const who = (p: DraftPick) => `${p.metadata.first_name} ${p.metadata.last_name}`;
      out.push({
        key: "draft",
        tag: `${season.season} rookie draft`,
        title: `${N(first.roster_id)} takes ${who(first)} first overall`,
        body: `${draft.picks.length} rookies off the board.` + (second ? ` ${N(second.roster_id)} went next with ${who(second)} (${second.metadata.position}).` : ""),
        href: "/picks/",
      });
    }
    const last = all.find((s) => Number(s.season) === Number(season.season) - 1);
    const bowl = last && badgerBowl(last, players);
    if (bowl)
      out.push({
        key: "champ",
        tag: "Defending champion",
        title: `${N(bowl.winner.rid)} still holds the ${bowl.season} title`,
        body: `Beat ${N(bowl.loser.rid)} by ${fmtMargin(bowl.margin)} in the final. Everyone else has until next December to do something about it.`,
        href: "/history/",
      });
  }
  return out;
}
