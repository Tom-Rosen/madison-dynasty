"use client";
import { useMemo } from "react";
import { buildPickTable, futureSeasons } from "./picks";
import { useIdentity } from "@/components/identity";
import { powerRatings, type SeasonInput } from "./stats";
import { LEAGUE_ID } from "./config";
import { wl } from "./format";
import { managerFor } from "./managers";
import { form, gradePickup, gradeTrade, ledger, pickValues, type TradeGrade } from "./moves";
import { avatarUrl, useDraft, useLeague, usePlayers, useRosters, useSeasons, useTradedPicks, useUsers, type Roster, type Transaction, type User } from "./sleeper";

export type Team = {
  rosterId: number;
  name: string; // team name, falling back to the owner's Sleeper username
  owner: string; // Sleeper display name
  avatar: string | null;
  wins: number;
  losses: number;
  ties: number;
  pf: number;
  pa: number;
  rank: number;
  roster: Roster;
};

// Sleeper splits points into an integer and a hundredths part.
const pts = (whole = 0, dec = 0) => whole + dec / 100;

/** A team's name: the one its manager set, else "Team Jake" from the manager list, else the Sleeper username. */
export const teamName = (u: Pick<User, "display_name" | "metadata">) => {
  const known = managerFor(u.display_name);
  return u.metadata?.team_name?.trim() || (known ? `Team ${known.name}` : u.display_name);
};

export function useTeams() {
  const league = useLeague();
  const users = useUsers();
  const rosters = useRosters();

  const teams = useMemo(() => {
    if (!users.data || !rosters.data) return undefined;
    const byUser = new Map(users.data.map((u) => [u.user_id, u]));
    return rosters.data
      .map((r) => {
        const u = r.owner_id ? byUser.get(r.owner_id) : undefined;
        const s = r.settings;
        return {
          rosterId: r.roster_id,
          name: u ? teamName(u) : `Team ${r.roster_id}`,
          owner: u?.display_name ?? "Open slot",
          avatar: avatarUrl(u?.metadata?.avatar || u?.avatar),
          wins: s.wins,
          losses: s.losses,
          ties: s.ties,
          pf: pts(s.fpts, s.fpts_decimal),
          pa: pts(s.fpts_against, s.fpts_against_decimal),
          rank: 0,
          roster: r,
        };
      })
      .sort((a, b) => b.wins - a.wins || b.ties - a.ties || b.pf - a.pf)
      .map((t, i) => ({ ...t, rank: i + 1 }));
  }, [users.data, rosters.data]);

  const byRoster = useMemo(() => new Map(teams?.map((t) => [t.rosterId, t])), [teams]);

  return {
    league: league.data,
    teams,
    byRoster,
    error: league.error || users.error || rosters.error,
    isLoading: !league.data || !teams,
  };
}

/** Every future pick for the next 3 seasons, with its current owner. */
export function usePickTable() {
  const { league, teams } = useTeams();
  const traded = useTradedPicks();
  const result = useMemo(() => {
    if (!league || !teams || !traded.data) return undefined;
    const seasons = futureSeasons(league.season, league.status);
    const ids = teams.map((t) => t.rosterId).sort((a, b) => a - b);
    return { seasons, rounds: league.settings.draft_rounds, cells: buildPickTable(seasons, league.settings.draft_rounds, ids, traded.data) };
  }, [league, teams, traded.data]);
  return { ...result, error: traded.error };
}

export type Manager = { name: string; avatar: string | null; rosterId?: number };

/** Every season shaped for lib/stats (newest first), plus a name for every manager who has ever played. */
export function useHistory() {
  const raw = useSeasons();
  const players = usePlayers();
  const { teams, byRoster } = useTeams();
  const { me } = useIdentity();
  const data = useMemo(() => {
    if (!raw.data) return undefined;
    const seasons: SeasonInput[] = raw.data.map(({ league, rosters, winners, losers, weeks }) => ({
      season: league.season,
      leagueId: league.league_id,
      playoffStart: Number(league.settings.playoff_week_start ?? 15),
      lastWeek: Number(league.settings.last_scored_leg ?? 0),
      playoffTeams: Number(league.settings.playoff_teams ?? 0) || undefined,
      tradeDeadline: Number(league.settings.trade_deadline ?? 0) || undefined,
      slots: league.roster_positions.filter((p) => p !== "BN"),
      owner: new Map(rosters.map((r) => [r.roster_id, r.owner_id ?? `roster-${r.roster_id}`])),
      // shortcut: uses each season's final taxi/IR, not week-by-week; fine unless lots of taxi players get promoted mid-season
      benchOnly: new Set(rosters.flatMap((r) => [...(r.taxi ?? []), ...(r.reserve ?? [])])),
      weeks,
      winners,
      losers,
    }));
    // Current team names win; managers who left keep the name from their latest season.
    const managers = new Map<string, Manager>();
    for (const { users } of [...raw.data].reverse())
      for (const u of users) managers.set(u.user_id, { name: teamName(u), avatar: avatarUrl(u.metadata?.avatar || u.avatar) });
    for (const t of teams ?? []) if (t.roster.owner_id) managers.set(t.roster.owner_id, { name: t.name, avatar: t.avatar, rosterId: t.rosterId });
    return { seasons, managers };
  }, [raw.data, teams]);
  const who = (owner: string): Manager => data?.managers.get(owner) ?? { name: "A former manager", avatar: null };
  // The Sleeper user behind the signed-in team, for highlighting "you" across seasons
  const myOwner = (me ? byRoster.get(me)?.roster.owner_id : undefined) ?? undefined;
  return { ...data, who, myOwner, players: players.data, error: raw.error, isLoading: !data || !players.data || !teams };
}

export { fmtMargin, fmtPts, fmtSigned, inSentence } from "./format";

export const record = (t: Pick<Team, "wins" | "losses" | "ties">) => wl({ w: t.wins, l: t.losses, t: t.ties });

export { ordinal } from "./format";

export type Pickup = ReturnType<typeof gradePickup>;

// The last grading and the raw Sleeper data it came from. Every page that asks shares it, since grading is the
// heaviest work on the site and each page's own useMemo would redo it.
let lastGrades: { deps: unknown[]; value: { trades: Map<string, TradeGrade>; pickups: Map<string, Pickup> } } | undefined;

/** Grades for every move this season, once the season's matchups (and its rookie draft, for pick values) are in. */
export function useGrades(txs?: Transaction[]) {
  const { seasons, players } = useHistory();
  const { byRoster } = useTeams();
  const draftQ = useDraft(LEAGUE_ID);
  // Between renewal and the rookie draft (prime pick-trading time) this season has no finished draft, so future
  // picks are valued from last season's class instead of counting as nothing
  const thisSeason = seasons?.find((s) => s.leagueId === LEAGUE_ID);
  const lastId = thisSeason && seasons!.find((s) => Number(s.season) === Number(thisSeason.season) - 1)?.leagueId;
  const currentDone = draftQ.data?.draft.status === "complete";
  const lastQ = useDraft(draftQ.data !== undefined && !currentDone ? lastId : undefined);
  const settled = (q: { data?: unknown; error?: unknown }) => q.data !== undefined || !!q.error;
  const draftReady = settled(draftQ) && (currentDone || !lastId || settled(lastQ));
  return useMemo(() => {
    const season = seasons?.find((s) => s.leagueId === LEAGUE_ID);
    if (!txs || !season || !players || !draftReady || !byRoster.size) return undefined;
    const deps = [txs, season.weeks, players, draftQ.data, lastQ.data, byRoster.values().next().value?.roster];
    if (lastGrades && deps.every((x, i) => x === lastGrades!.deps[i])) return lastGrades.value;
    const led = ledger(season.weeks, { slots: season.slots, players });
    const rosters = new Map([...byRoster].map(([rid, t]) => [rid, t.roster.players ?? []]));
    const previous = seasons!.find((s) => Number(s.season) === Number(season.season) - 1);
    // Team strength this season so far (z-score of power rating); before week 2 there's nothing to go on, so everyone is 0
    const { rows, weeks } = powerRatings(season);
    const mu = rows.reduce((s, r) => s + r.rating, 0) / (rows.length || 1);
    const sd = Math.sqrt(rows.reduce((s, r) => s + (r.rating - mu) ** 2, 0) / Math.max(1, rows.length - 1)) || 1;
    const contend = new Map(weeks >= 2 ? rows.map((r) => [r.rid, (r.rating - mu) / sd]) : []);
    const d = draftQ.data;
    const rookies = new Map(d?.draft.status === "complete" ? d.picks.map((p) => [p.player_id, p.round]) : []);
    const dyn = { players, form: form(season.weeks, previous?.weeks), rosters, contend, rookies };
    const v = currentDone ? d : lastQ.data;
    // Per round from the draft itself: last season's class may have had fewer teams than the league has now
    const perRound = v?.picks.filter((p) => p.round === 1).length || byRoster.size;
    const draft =
      v?.draft.status === "complete"
        ? { season: v.draft.season, picks: v.picks, slotToRoster: v.draft.slot_to_roster_id, values: pickValues(v.picks, led, perRound, dyn) }
        : undefined;
    const trades = new Map<string, TradeGrade>();
    const pickups = new Map<string, Pickup>();
    for (const t of txs)
      if (t.type === "trade") trades.set(t.transaction_id, gradeTrade(t, led, draft, dyn));
      else pickups.set(t.transaction_id, gradePickup(t, led, season.lastWeek, rosters));
    lastGrades = { deps, value: { trades, pickups } };
    return lastGrades.value;
  }, [txs, seasons, players, draftQ.data, lastQ.data, currentDone, draftReady, byRoster]);
}
export type Grades = NonNullable<ReturnType<typeof useGrades>>;
