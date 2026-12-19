"use client";
import { useMemo } from "react";
import { buildPickTable, futureSeasons } from "./picks";
import { avatarUrl, useLeague, useRosters, useTradedPicks, useUsers, type Roster } from "./sleeper";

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

/** Lowercase letters and digits only, so “Why not me” matches why not me. */
export const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** A team name for use mid-sentence: drops trailing punctuation so "Cost me everything." doesn't end the sentence early. */
export const inSentence = (name: string) => name.replace(/[.!?]+$/, "");

export const fmtPts = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const record = (t: Pick<Team, "wins" | "losses" | "ties">) =>
  `${t.wins}–${t.losses}${t.ties ? `–${t.ties}` : ""}`;

export const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
