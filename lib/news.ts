// Headlines for the News tab, written straight from league data. Pure (no React, no fetch) so it runs under `node --test`.
import { fmtMargin, fmtPts, fmtSigned, inSentence, ordinal, pickLabel, wl } from "./format.ts";
import { badgerBowl } from "./badger-bowl.ts";
import { form, outlook, tradeLine, type Asset, type TradeGrade } from "./moves.ts";
import { roundWeek } from "./bracket.ts";
import { luck as luckOf, margin, regularSeason, runs, seasonGames, weekGames, weekReport, type Game, type SeasonInput } from "./stats.ts";
import type { DraftPick, Players, Transaction } from "./sleeper";

/** The longer read behind a story, shown when it's opened: a small table and an optional closing line. */
export type Report = { heading: string; rows: { label: string; value: string; note?: string }[]; note?: string };
export type Headline = { key: string; tag: string; title: string; body: string; href?: string; report?: Report };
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
 * Where every team stands with `left` regular-season games to go. Clinched: losing out, fewer than `spots` other teams
 * could still match its wins. Eliminated: winning out, at least `spots` teams are already past it. A tie on wins
 * counts against a team either way, since points for breaks it and that's still being played for.
 */
export function playoffRace(season: SeasonInput, spots: number, left: number) {
  const table = [...regularSeason(season)].map(([rid, r]) => ({ rid, ...r, wins: r.w + r.t / 2 })).sort((a, b) => a.rank - b.rank);
  return table.map((me) => {
    const others = table.filter((o) => o !== me);
    const clinched = others.filter((o) => o.wins + left >= me.wins).length < spots;
    const out = others.filter((o) => o.wins > me.wins + left).length >= spots;
    return { ...me, status: clinched ? "Clinched" : out ? "Eliminated" : me.rank <= spots ? "In for now" : "Out for now" };
  });
}

/**
 * Stories about what's coming rather than what happened: the trade deadline and the last week of the regular season
 * a week ahead, and the Toilet Bowl's and the championship's final games once their teams are set.
 */
function previews(season: SeasonInput, N: (rid: number) => string, moves?: GradedMoves): Headline[] {
  const out: Headline[] = [];
  const now = season.lastWeek + 1; // the week being played
  const spots = season.playoffTeams ?? 0;
  const reg = regularSeason(season);
  const rec = (rid: number) => wl(reg.get(rid) ?? { w: 0, l: 0, t: 0 });
  const names = (rids: number[]) => (rids.length < 3 ? rids.map(N).join(" and ") : `${rids.slice(0, -1).map(N).join(", ")} and ${N(rids.at(-1)!)}`);

  // A week before the deadline week. Sleeper stores "no deadline" as a week past the season, which never matches here.
  const deadline = season.tradeDeadline;
  if (deadline && deadline < season.playoffStart && now === deadline - 1 && spots) {
    const table = [...reg].map(([rid, r]) => ({ rid, ...r, wins: r.w + r.t / 2 })).sort((a, b) => a.rank - b.rank);
    const line = table[spots - 1]?.wins ?? 0; // wins of the team holding the last playoff spot
    const sellers = table.filter((t) => t.wins <= line - 2).map((t) => t.rid);
    // Trades are graded a moment after the rest loads; until then the story leaves the count out rather than say zero
    const deals = moves?.trades.filter(({ t }) => t.leg <= now);
    const count = new Map<number, number>();
    for (const { t } of deals ?? []) for (const rid of t.roster_ids) count.set(rid, (count.get(rid) ?? 0) + 1);
    const busiest = [...count].sort((a, b) => b[1] - a[1])[0];
    out.push({
      key: "deadline",
      tag: `Trade deadline · week ${deadline}`,
      title: "One week to the trade deadline",
      body:
        (deals ? `${deals.length} ${deals.length === 1 ? "trade" : "trades"} so far this season` + (busiest ? `, ${N(busiest[0])} in on ${busiest[1]} of them. ` : ". ") : "") +
        (sellers.length
          ? `${names(sellers)} ${sellers.length === 1 ? "sits" : "sit"} two or more games out of a playoff spot. Time to sell?`
          : "Nobody is more than a game out of a playoff spot, so everyone’s a buyer."),
      href: "/transactions/",
      report: {
        heading: "Buyers and sellers",
        rows: table.map((t) => ({
          label: `${t.rank}. ${N(t.rid)}`,
          value: rec(t.rid),
          note: [t.rank <= spots ? "Buyer" : t.wins <= line - 2 ? "Seller" : "On the bubble", deals && `${count.get(t.rid) ?? 0} ${count.get(t.rid) === 1 ? "trade" : "trades"} so far`]
            .filter(Boolean)
            .join(" · "),
        })),
        note: `Buyers hold a playoff spot; sellers are two or more games behind the ${ordinal(spots)} seed.`,
      },
    });
  }

  // A week before the final week of the regular season
  if (spots && now === season.playoffStart - 1) {
    const race = playoffRace(season, spots, 1);
    const open = spots - race.filter((t) => t.status === "Clinched").length;
    const alive = race.filter((t) => t.status === "In for now" || t.status === "Out for now");
    const lastIn = race[spots - 1], firstOut = race[spots];
    out.push({
      key: "race",
      tag: `Playoff race · week ${now}`,
      title: open > 0 ? `One week left, ${open === 1 ? "one playoff spot" : `${open} playoff spots`} still open` : "The playoff field is set with a week to spare",
      body:
        open > 0 && lastIn && firstOut
          ? `${N(lastIn.rid)} holds the last spot at ${rec(lastIn.rid)}; ${N(firstOut.rid)} is right behind at ${rec(firstOut.rid)}. ` +
            `${alive.length} teams are still playing for ${open === 1 ? "it" : "them"}, and the playoffs start in week ${season.playoffStart}.`
          : `All ${spots} spots are locked. The last week of the regular season only shuffles the seeds; the playoffs start in week ${season.playoffStart}.`,
      href: "/seasons/",
      report: {
        heading: "Where everyone stands",
        rows: race.map((t) => ({ label: `${t.rank}. ${N(t.rid)}`, value: rec(t.rid), note: t.status })),
        note: "Ties on record go to points for, so a team that could only tie its way in still counts as alive.",
      },
    });
  }

  // Each final once both teams are known, which is when the round before it is scored: from then until its games are
  // played (Tuesday to Sunday of the final's own week)
  const finals: [string, string, (typeof season.winners)[number] | undefined, (a: number, b: number) => string][] = [
    ["championship", "Championship", season.winners.find((m) => m.p === 1), (a, b) => `${N(a)} and ${N(b)} play for the title`],
    ["toilet", "Toilet Bowl", season.losers.find((m) => m.p === 1), (a, b) => `${N(a)} and ${N(b)} play to stay out of last`],
  ];
  for (const [key, tag, m, title] of finals) {
    if (!m || m.t1 == null || m.t2 == null || m.w != null || now !== roundWeek(m.r, season.playoffStart)) continue;
    const [a, b] = [m.t1, m.t2];
    const meetings = seasonGames(season).filter((g) => g.week < season.playoffStart && new Set([g.a.rid, g.b.rid, a, b]).size === 2);
    const aWins = meetings.filter((g) => (g.a.rid === a ? g.a.pts > g.b.pts : g.b.pts > g.a.pts)).length;
    const series = !meetings.length
      ? "They didn’t meet in the regular season."
      : aWins * 2 === meetings.length
        ? `They split ${meetings.length} regular-season meetings.`
        : `${N(aWins * 2 > meetings.length ? a : b)} won ${Math.max(aWins, meetings.length - aWins)} of ${meetings.length} regular-season meetings.`;
    const week = roundWeek(m.r, season.playoffStart);
    out.push({
      key,
      tag: `${tag} · week ${week}`,
      title: title(a, b),
      body:
        (key === "championship" ? `The final is week ${week}. ` : `The loser of week ${week}’s game finishes last, which everyone will remember. `) + series,
      // no link: the bracket is right above the news on this page
      report: {
        heading: "Tale of the tape",
        rows: [a, b].map((rid) => {
          const r = reg.get(rid);
          const last = season.weeks.get(season.lastWeek)?.find((x) => x.roster_id === rid)?.points;
          return {
            label: N(rid),
            value: rec(rid),
            note: [r && `${ordinal(r.rank)} seed`, r && `${fmtPts(r.pf)} points for`, last != null && `${fmtPts(last)} last week`].filter(Boolean).join(" · "),
          };
        }),
        note: series,
      },
    });
  }
  return out;
}

/**
 * The News tab's stories, most important first: anything coming up this week (see previews), last week's recap, record-book scores, streaks, luck, the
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
  const who = (id: string) => players[id]?.n ?? "a player";
  const asset = (a: Asset) =>
    a.kind === "player" ? who(a.id) : a.kind === "pick" ? `${a.season} round ${a.round} pick${a.player ? ` (${who(a.player)})` : ""}` : `$${a.amount} FAAB`;
  const haul = (g: TradeGrade): Report => ({
    heading: "What each side got",
    rows: g.sides.map((x) => ({
      label: N(x.rid),
      value: x.tier ? [x.tier.grade, x.tier.label].filter(Boolean).join(" · ") : "Too early to say",
      note: x.assets.map(asset).join(", ") || "Nothing of note",
    })),
    note: "Grades count lineup points since the deal plus what each player and pick is likely worth from here.",
  });
  const out: Headline[] = previews(season, N, moves);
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
      report: {
        heading: `Every game, week ${week}`,
        rows: weekGames(season, week).map((g) => {
          const [w, l] = winner(g);
          return { label: `${N(w.rid)} over ${N(l.rid)}`, value: `${fmtPts(w.pts)}–${fmtPts(l.pts)}` };
        }),
        note:
          rep.worstCall &&
          `Worst lineup call: ${N(rep.worstCall.rid)} benched ${who(rep.worstCall.benched.id)} (${fmtPts(rep.worstCall.benched.pts)})` +
            (rep.worstCall.started ? ` and started ${who(rep.worstCall.started.id)} (${fmtPts(rep.worstCall.started.pts)}).` : "."),
      },
    });

    // Where this week's best and worst scores land among every score since the league moved to Sleeper
    const book = all.flatMap(seasonGames).flatMap((g) => [g.a, g.b].map((x) => ({ rid: x.rid, pts: x.pts, season: g.season, week: g.week })));
    const scores = book.map((b) => b.pts);
    // shortcut: names past scores by roster's current team; wrong if a roster changed managers, fine while the league keeps its ten
    const ranked = (best: boolean): Report => ({
      heading: best ? "The league's best scores" : "The league's worst scores",
      rows: [...book]
        .sort((a, b) => (best ? b.pts - a.pts : a.pts - b.pts))
        .slice(0, RECORD_RANK)
        .map((b, i) => ({ label: `${i + 1}. ${N(b.rid)}`, value: fmtPts(b.pts), note: `${b.season}, week ${b.week}` })),
    });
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
        report: ranked(true),
      });
    if (lowRank <= RECORD_RANK)
      out.push({
        key: "record-low",
        tag: "Record watch",
        title: lowRank === 1 ? "The worst score in league history" : `The ${ordinal(lowRank)}-worst score in league history`,
        body: `${N(rep.low.rid)} put up ${fmtPts(rep.low.pts)} in week ${week}. It’s in the record book now, forever.`,
        href: "/history/",
        report: ranked(false),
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
      report: {
        heading: "Every streak of two or more",
        rows: runs
          .filter(([, r]) => r.len >= 2)
          .sort((a, b) => b[1].len - a[1].len)
          .map(([rid, r]) => ({ label: N(rid), value: `${r.won ? "Won" : "Lost"} ${r.len}` })),
      },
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
        report: {
          heading: "Every team's luck",
          rows: luck.map((x) => ({ label: N(x.rid), value: `${x.r.w}–${x.r.l}`, note: `${fmtSigned(x.luck, (n) => n.toFixed(1))} wins vs. an average schedule` })),
          note: "Luck is real wins minus the wins a team’s scores would earn if it played everyone every week.",
        },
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
        report: haul(heist.g),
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
        report: haul(x.g),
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
        report: {
          heading: `Notable moves, last ${WIRE_DAYS} days`,
          rows: wire.map((m) => ({
            label: `${N(m.rid)} ${m.cut ? "cut" : "added"}`,
            value: who(m.id),
            note: [players[m.id]?.p, players[m.id]?.a && `age ${players[m.id]!.a}`, dated(m.t.created)].filter(Boolean).join(" · "),
          })),
        },
      });
    }
    // Kickers and defenses top the raw list every year; the best skill-position add is the better story.
    const finds = moves.pickups
      .map((p) => ({ ...p, id: Object.keys(p.t.adds ?? {})[0] }))
      .filter((p) => p.id && p.started > 0 && !["K", "DEF"].includes(players[p.id]?.p ?? ""))
      .sort((a, b) => b.started - a.started);
    const pickup = finds[0];
    if (pickup && pickup.started > 0) {
      const bid = pickup.t.type === "waiver" ? pickup.t.settings?.waiver_bid : undefined;
      out.push({
        key: "pickup",
        tag: "Pickup of the year",
        title: `${N(pickup.rid)} found ${players[pickup.id]?.n ?? "a gem"} on the wire`,
        body: `Grabbed in week ${pickup.t.leg}${bid != null ? ` for $${bid}` : " as a free agent"}, and ${fmtPts(pickup.started)} points in the lineup since.`,
        href: "/transactions/",
        report: {
          heading: "The season's best pickups",
          rows: finds.slice(0, 5).map((p) => ({ label: who(p.id), value: `${fmtPts(p.started)} pts`, note: `${N(p.rid)}, week ${p.t.leg}` })),
          note: "Points count only while the player was in that team’s starting lineup.",
        },
      });
    }
  }

  // Before kickoff there are no games to write about, so the draft and last season's champion fill in
  if (!week) {
    if (draft?.status === "complete" && draft.picks.length) {
      const [first, second] = [...draft.picks].sort((a, b) => a.pick_no - b.pick_no);
      const rookie = (p: DraftPick) => `${p.metadata.first_name} ${p.metadata.last_name}`;
      out.push({
        key: "draft",
        tag: `${season.season} rookie draft`,
        title: `${N(first.roster_id)} takes ${rookie(first)} first overall`,
        body: `${draft.picks.length} rookies off the board.` + (second ? ` ${N(second.roster_id)} went next with ${rookie(second)} (${second.metadata.position}).` : ""),
        href: "/picks/",
        report: {
          heading: "The first round",
          rows: [...draft.picks]
            .filter((p) => p.round === 1)
            .sort((a, b) => a.pick_no - b.pick_no)
            .map((p) => ({ label: `${pickLabel(1, p.pick_no, season.owner.size)} ${N(p.roster_id)}`, value: rookie(p), note: [p.metadata.position, p.metadata.team].filter(Boolean).join(", ") })),
        },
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
        report: {
          heading: `The ${bowl.season} final`,
          rows: [bowl.winner, bowl.loser].map((x) => ({ label: N(x.rid), value: fmtPts(x.pts), note: `${ordinal(x.seed)} seed, ${x.rec.w}–${x.rec.l} in the regular season` })),
          note: bowl.mvp && `MVP: ${who(bowl.mvp.id)} with ${fmtPts(bowl.mvp.pts)}.`,
        },
      });
  }
  return out;
}
