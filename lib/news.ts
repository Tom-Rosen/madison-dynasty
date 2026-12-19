// Headlines for the News tab, written straight from league data. Pure (no React, no fetch) so it runs under `node --test`.
import { fmtMargin, fmtPts, inSentence, ordinal } from "./format.ts";
import { tradeLine, type TradeGrade } from "./moves.ts";
import { allPlay, margin, regularSeason, seasonGames, weekReport, type Game, type SeasonInput } from "./stats.ts";
import type { Players, Transaction } from "./sleeper";

export type Headline = { key: string; emoji: string; tag: string; title: string; body: string; href?: string };
export type GradedMoves = {
  trades: { t: Transaction; g: TradeGrade }[];
  pickups: { t: Transaction; rid: number; started: number }[];
};

/** How many top or bottom all-time scores count as "record watch" news. */
const RECORD_RANK = 5;
/** Win or loss streaks shorter than this aren't news. */
const STREAK_MIN = 3;

const winner = (g: Game) => (g.a.pts >= g.b.pts ? [g.a, g.b] : [g.b, g.a]);

/** The current run of wins or losses for every team this season, a tie ending it. */
export function streaks(season: SeasonInput) {
  const runs = new Map<number, { won: boolean; len: number }>();
  for (const g of seasonGames(season).sort((x, y) => x.week - y.week))
    for (const [me, opp] of [[g.a, g.b], [g.b, g.a]]) {
      if (me.pts === opp.pts) {
        runs.delete(me.rid);
        continue;
      }
      const won = me.pts > opp.pts;
      const run = runs.get(me.rid);
      runs.set(me.rid, run && run.won === won ? { won, len: run.len + 1 } : { won, len: 1 });
    }
  return runs;
}

/**
 * The News tab's stories, most important first: last week's recap, record-book scores, streaks, luck, the
 * season's most lopsided trade, the latest trade and the best pickup. A story only appears when the data backs it.
 */
export function headlines(season: SeasonInput, all: SeasonInput[], players: Players, teamName: (rid: number) => string, moves?: GradedMoves): Headline[] {
  const N = (rid: number) => inSentence(teamName(rid));
  const out: Headline[] = [];
  const week = season.lastWeek;
  const rep = week ? weekReport(season, week, players) : undefined;

  if (rep) {
    const [bw, bl] = winner(rep.blowout);
    const [cw, cl] = winner(rep.closest);
    out.push({
      key: "week",
      emoji: rep.playoffs ? "🏈" : "📰",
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
        emoji: "🏛️",
        tag: "Record watch",
        title: highRank === 1 ? "A new league record" : `The ${ordinal(highRank)}-best score in league history`,
        body: `${N(rep.high.rid)}’s ${fmtPts(rep.high.pts)} in week ${week} ${highRank === 1 ? "tops" : "ranks among"} all ${scores.length} scores since ${since}.`,
        href: "/history/",
      });
    if (lowRank <= RECORD_RANK)
      out.push({
        key: "record-low",
        emoji: "🪦",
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
      emoji: hot ? "🔥" : "🧊",
      tag: "Streaks",
      title: hot ? `${N(hot[0])} has won ${hot[1].len} straight` : `${N(cold![0])} can’t buy a win`,
      body: hot ? (coldLine ? `At the other end, ${coldLine}` : "Nobody else is on a run worth mentioning.") : coldLine!,
    });
  }

  // Luck: real wins minus the wins a team's scores earn against the whole league every week (all-play)
  const reg = regularSeason(season);
  const field = allPlay(season);
  const luck = [...reg].map(([rid, r]) => {
    const ap = field.get(rid) ?? { w: 0, l: 0, t: 0 };
    const games = r.w + r.l + r.t;
    const fair = ((ap.w + ap.t / 2) / (ap.w + ap.l + ap.t || 1)) * games;
    return { rid, r, luck: r.w + r.t / 2 - fair, fair, games };
  });
  if (luck.length && luck[0].games >= 3) {
    luck.sort((a, b) => b.luck - a.luck);
    const [lucky, cursed] = [luck[0], luck[luck.length - 1]];
    if (lucky.luck >= 1 || cursed.luck <= -1)
      out.push({
        key: "luck",
        emoji: "🍀",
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
        emoji: w!.tier!.emoji,
        tag: "Heist of the season",
        title: `${N(w!.rid)} fleeced ${N(l!.rid)}`,
        body: `The week ${heist.t.leg} deal has given ${N(w!.rid)} ${fmtPts(w!.pts)} points and ${N(l!.rid)} ${fmtPts(l!.pts)}.`,
        href: "/transactions/",
      });
    }
    const latest = [...moves.trades].sort((a, b) => b.t.created - a.t.created)[0];
    if (latest && latest !== heist) {
      const [a, b] = latest.t.roster_ids;
      out.push({
        key: "latest-trade",
        emoji: latest.g.key === "early" ? "⏳" : latest.g.winner?.tier?.emoji ?? "🤝",
        tag: `Latest deal · week ${latest.t.leg}`,
        title: `${N(a)} and ${N(b)} make a trade`,
        body: tradeLine(latest.g, latest.t.transaction_id, N),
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
        emoji: "💎",
        tag: "Pickup of the year",
        title: `${N(pickup.rid)} found ${players[pickup.id]?.n ?? "a gem"} on the wire`,
        body: `Grabbed in week ${pickup.t.leg}${bid != null ? ` for $${bid}` : " as a free agent"}, and ${fmtPts(pickup.started)} points in the lineup since.`,
        href: "/transactions/",
      });
    }
  }
  return out;
}
