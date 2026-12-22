"use client";
// Every Sleeper call lives here. Pages use these hooks and never call fetch directly.
import { useMemo } from "react";
import useSWR from "swr";
import { BASE_PATH, LEAGUE_ID } from "./config";
import type { BracketMatch } from "./bracket";
import type { TradedPick } from "./picks";

const API = "https://api.sleeper.app/v1";
const MIN = 60_000;

export type League = {
  league_id: string;
  name: string;
  season: string;
  status: "pre_draft" | "drafting" | "in_season" | "post_season" | "complete";
  roster_positions: string[];
  previous_league_id: string | null;
  settings: { draft_rounds: number; playoff_teams?: number; playoff_week_start?: number; last_scored_leg?: number; [k: string]: unknown };
};

export type User = {
  user_id: string;
  display_name: string;
  avatar: string | null;
  metadata?: { team_name?: string; avatar?: string };
};

export type Roster = {
  roster_id: number;
  owner_id: string | null;
  players: string[] | null;
  starters: string[] | null;
  taxi: string[] | null;
  reserve: string[] | null;
  settings: {
    wins: number;
    losses: number;
    ties: number;
    fpts: number;
    fpts_decimal?: number;
    fpts_against?: number;
    fpts_against_decimal?: number;
  };
};

export type Transaction = {
  transaction_id: string;
  type: "trade" | "waiver" | "free_agent" | "commissioner";
  status: "complete" | "failed" | "pending";
  created: number;
  leg: number;
  roster_ids: number[];
  adds: Record<string, number> | null;
  drops: Record<string, number> | null;
  draft_picks: TradedPick[];
  waiver_budget: { sender: number; receiver: number; amount: number }[];
  settings: { waiver_bid?: number } | null;
};

export type Matchup = {
  roster_id: number;
  matchup_id: number | null;
  points: number;
  starters?: string[]; // lined up with the league's roster_positions minus BN; "0" is an empty slot
  starters_points?: number[];
  players?: string[]; // whole roster that week, taxi and IR included
  players_points?: Record<string, number>;
};

export type NflState = { week: number; season: string; season_type: string };

/** Trimmed player map built by scripts/fetch-players.mjs: n=name, p=position, t=NFL team, a=age, i=injury status, d=depth chart spot */
export type Players = Record<string, { n: string; p: string; t: string | null; a: number | null; i?: string; d?: number }>;

async function get<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Request failed (${res.status}): ${url}`);
  return res.json();
}

// SWR caches each response across pages; `ttl` matches the refresh table in CLAUDE.md.
function useSleeper<T>(path: string, ttl: number) {
  return useSWR<T>(API + path, get, { dedupingInterval: ttl, refreshInterval: ttl, revalidateOnFocus: false });
}

export const useLeague = () => useSleeper<League>(`/league/${LEAGUE_ID}`, 60 * MIN);
export const useUsers = () => useSleeper<User[]>(`/league/${LEAGUE_ID}/users`, 60 * MIN);
export const useRosters = () => useSleeper<Roster[]>(`/league/${LEAGUE_ID}/rosters`, 10 * MIN);
export const useTradedPicks = () => useSleeper<TradedPick[]>(`/league/${LEAGUE_ID}/traded_picks`, 60 * MIN);

export const useWinnersBracket = () => useSleeper<BracketMatch[]>(`/league/${LEAGUE_ID}/winners_bracket`, 60 * MIN);
export const useLosersBracket = () => useSleeper<BracketMatch[]>(`/league/${LEAGUE_ID}/losers_bracket`, 60 * MIN);
export const useNflState = () => useSleeper<NflState>(`/state/nfl`, 60 * MIN);

/** Matchups (with live points) for several weeks at once, keyed by week. Pass an empty list to skip. */
export function useMatchupWeeks(weeks: number[]) {
  return useSWR(
    weeks.length ? ["matchups", LEAGUE_ID, ...weeks] : null,
    async () => {
      const lists = await Promise.all(weeks.map((w) => get<Matchup[]>(`${API}/league/${LEAGUE_ID}/matchups/${w}`)));
      return new Map(weeks.map((w, i) => [w, lists[i]]));
    },
    { dedupingInterval: 10 * MIN, refreshInterval: 10 * MIN, revalidateOnFocus: false }
  );
}

export type SeasonData = {
  league: League;
  users: User[];
  rosters: Roster[];
  winners: BracketMatch[];
  losers: BracketMatch[];
  weeks: Map<number, Matchup[]>; // every fully scored week
};

// Weeks already fetched, per league. A scored week stops changing once a later one is scored, so a refresh fetches
// only the newest week it holds (for late stat corrections) and anything after it.
const heldWeeks = new Map<string, Map<number, Matchup[]>>();

async function fetchSeason(league: League): Promise<SeasonData> {
  const base = `${API}/league/${league.league_id}`;
  const weekNums = Array.from({ length: Number(league.settings.last_scored_leg ?? 0) }, (_, i) => i + 1);
  const held = heldWeeks.get(league.league_id);
  const newest = held?.size ? Math.max(...held.keys()) : 0;
  const [users, rosters, winners, losers, lists] = await Promise.all([
    get<User[]>(`${base}/users`),
    get<Roster[]>(`${base}/rosters`),
    get<BracketMatch[]>(`${base}/winners_bracket`),
    get<BracketMatch[]>(`${base}/losers_bracket`),
    Promise.all(weekNums.map((w) => (w < newest && held!.has(w) ? held!.get(w)! : get<Matchup[]>(`${base}/matchups/${w}`)))),
  ]);
  const weeks = new Map(weekNums.map((w, i) => [w, lists[i]]));
  heldWeeks.set(league.league_id, weeks);
  return { league, users, rosters, winners: winners ?? [], losers: losers ?? [], weeks };
}

/**
 * Every season of the league, newest first, following previous_league_id back to the first Sleeper season.
 * Completed seasons never change, so they load once; only a season still being played refreshes every 10 minutes.
 */
export function useSeasons() {
  const chain = useSWR(
    ["league-chain", LEAGUE_ID],
    async () => {
      const leagues: League[] = [];
      for (let id: string | null = LEAGUE_ID; id && id !== "0"; ) {
        const league: League = await get<League>(`${API}/league/${id}`);
        leagues.push(league);
        id = league.previous_league_id;
      }
      return leagues;
    },
    { dedupingInterval: 60 * MIN, refreshInterval: 60 * MIN, revalidateOnFocus: false }
  );
  const done = chain.data?.filter((l) => l.status === "complete");
  const live = chain.data?.filter((l) => l.status !== "complete");
  const past = useSWR(
    done ? ["seasons-done", ...done.map((l) => l.league_id)] : null,
    async () => {
      // The daily build saves finished seasons to one file; anything it lacks (or has short) comes from Sleeper
      type Saved = Omit<SeasonData, "league" | "weeks"> & { weeks: [number, Matchup[]][] };
      const saved = await get<Record<string, Saved>>(`${BASE_PATH}/seasons.json`).catch(() => ({}) as Record<string, Saved>);
      return Promise.all(
        done!.map((league) => {
          const s = saved[league.league_id];
          return s && s.weeks.length === Number(league.settings.last_scored_leg ?? 0) ? { ...s, league, weeks: new Map(s.weeks) } : fetchSeason(league);
        })
      );
    },
    { revalidateIfStale: false, revalidateOnFocus: false, revalidateOnReconnect: false }
  );
  // Re-read the league itself too, so a newly scored week shows up on the next refresh.
  const current = useSWR(
    live ? ["seasons-live", ...live.map((l) => l.league_id)] : null,
    () => Promise.all(live!.map((l) => get<League>(`${API}/league/${l.league_id}`).then(fetchSeason))),
    {
      dedupingInterval: 10 * MIN,
      refreshInterval: 10 * MIN,
      revalidateOnFocus: false,
    }
  );
  const data = useMemo(
    () => (past.data && current.data ? [...current.data, ...past.data].sort((a, b) => Number(b.league.season) - Number(a.league.season)) : undefined),
    [past.data, current.data]
  );
  return { data, error: chain.error || past.error || current.error };
}

export type Draft = {
  draft_id: string;
  season: string;
  type: string; // "snake", "linear" or "auction"
  status: string;
  settings: { rounds: number; player_type?: number }; // player_type 1 = rookies only; 0 = everyone (startup or expansion)
  slot_to_roster_id: Record<string, number> | null; // which team's pick each draft slot started as
};
export type DraftPick = {
  round: number;
  pick_no: number;
  draft_slot: number;
  roster_id: number; // the team that made the pick
  player_id: string;
  metadata: { first_name: string; last_name: string; position: string; team: string };
};

/** A season's draft and every pick in it. Drafts don't change once complete, so this is cached for a day. */
export function useDraft(leagueId: string | undefined) {
  return useSWR(
    leagueId ? ["draft", leagueId] : null,
    async () => {
      const drafts = await get<Draft[]>(`${API}/league/${leagueId}/drafts`);
      // Prefer the rookie draft, so an expansion (or any vets) draft in the same league isn't graded as the rookie class
      const rookie = (d: Draft) => d.settings?.player_type === 1;
      const done = (d: Draft) => d.status === "complete";
      const first = drafts.find((d) => rookie(d) && done(d)) ?? drafts.find(rookie) ?? drafts.find(done) ?? drafts[0];
      if (!first) return null;
      const [draft, picks] = await Promise.all([get<Draft>(`${API}/draft/${first.draft_id}`), get<DraftPick[]>(`${API}/draft/${first.draft_id}/picks`)]);
      return { draft, picks };
    },
    { dedupingInterval: 24 * 60 * MIN, revalidateOnFocus: false }
  );
}

const TX_WEEKS = Array.from({ length: 18 }, (_, i) => i + 1);

/** All transactions for the season (weeks 1–18 in parallel), newest first. */
export function useTransactions() {
  return useSWR(
    ["transactions", LEAGUE_ID],
    async () => {
      const weeks = await Promise.all(
        TX_WEEKS.map((w) => get<Transaction[]>(`${API}/league/${LEAGUE_ID}/transactions/${w}`))
      );
      return weeks
        .flat()
        .filter((t) => t.status === "complete")
        .sort((a, b) => b.created - a.created);
    },
    { dedupingInterval: 10 * MIN, refreshInterval: 10 * MIN, revalidateOnFocus: false }
  );
}

/** Static file refreshed daily by the deploy workflow; never fetched from Sleeper in the browser. */
export type WeekStat = { team: string | null; opp: string | null; stats: Record<string, number | undefined> };

/** Every player's NFL box score for one week, keyed by player id, with the team they played for that week. Only fetched on demand (~110 KB). */
export function useWeekStats(season: string | undefined, week: number | undefined, live = false) {
  return useSWR(
    season && week ? ["week-stats", season, week] : null,
    async () => {
      const pos = ["QB", "RB", "WR", "TE", "K", "DEF"].map((p) => `position[]=${p}`).join("&");
      const rows = await get<{ player_id: string; team: string | null; opponent: string | null; stats: WeekStat["stats"] }[]>(
        `https://api.sleeper.com/stats/nfl/${season}/${week}?season_type=regular&${pos}`
      );
      return Object.fromEntries(rows.map((r) => [r.player_id, { team: r.team, opp: r.opponent, stats: r.stats }])) as Record<string, WeekStat>;
    },
    live
      ? { dedupingInterval: 10 * MIN, refreshInterval: 10 * MIN, revalidateOnFocus: false }
      : { revalidateIfStale: false, revalidateOnFocus: false, revalidateOnReconnect: false }
  );
}

export const teamLogoUrl = (team: string) => `https://sleepercdn.com/images/team_logos/nfl/${team.toLowerCase()}.png`;

export function usePlayers() {
  return useSWR<Players>(`${BASE_PATH}/players.json`, get, {
    revalidateIfStale: false,
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
  });
}

export const avatarUrl = (id: string | null | undefined) =>
  id ? (id.startsWith("http") ? id : `https://sleepercdn.com/avatars/thumbs/${id}`) : null;
