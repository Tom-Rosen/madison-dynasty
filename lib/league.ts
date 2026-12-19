"use client";
import { useMemo } from "react";
import { buildPickTable, futureSeasons } from "./picks";
import { useIdentity } from "@/components/identity";
import type { SeasonInput } from "./stats";
import { avatarUrl, useLeague, usePlayers, useRosters, useSeasons, useTradedPicks, useUsers, type Roster } from "./sleeper";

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

/** Rosters joined with their owners, sorted by standings (wins, then points for). */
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
          name: u?.metadata?.team_name?.trim() || u?.display_name || `Team ${r.roster_id}`,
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
      for (const u of users) managers.set(u.user_id, { name: u.metadata?.team_name?.trim() || u.display_name, avatar: avatarUrl(u.metadata?.avatar || u.avatar) });
    for (const t of teams ?? []) if (t.roster.owner_id) managers.set(t.roster.owner_id, { name: t.name, avatar: t.avatar, rosterId: t.rosterId });
    return { seasons, managers };
  }, [raw.data, teams]);
  const who = (owner: string): Manager => data?.managers.get(owner) ?? { name: "A former manager", avatar: null };
  // The Sleeper user behind the signed-in team, for highlighting "you" across seasons
  const myOwner = (me ? byRoster.get(me)?.roster.owner_id : undefined) ?? undefined;
  return { ...data, who, myOwner, players: players.data, error: raw.error, isLoading: !data || !players.data || !teams };
}

/** Lowercase letters and digits only, so “Why not me” matches why not me. */
export const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** A team name for use mid-sentence: drops trailing punctuation so "Cost me everything." doesn't end the sentence early. */
export const inSentence = (name: string) => name.replace(/[.!?]+$/, "");

export const fmtPts = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Margins under a point get hundredths, so a 0.04-point game doesn't read as a tie. */
export const fmtMargin = (n: number) => (n < 1 ? n.toFixed(2) : fmtPts(n));

/** "+12.4" or "−3.0" (true minus sign); pass fmtMargin for hundredths on small gaps. */
export const fmtSigned = (n: number, fmt: (n: number) => string = fmtPts) => `${n >= 0 ? "+" : "−"}${fmt(Math.abs(n))}`;

export const record = (t: Pick<Team, "wins" | "losses" | "ties">) =>
  `${t.wins}–${t.losses}${t.ties ? `–${t.ties}` : ""}`;

export { ordinal } from "./format";
