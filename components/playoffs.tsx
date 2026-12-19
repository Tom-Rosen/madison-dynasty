"use client";
import Link from "next/link";
import { useMemo } from "react";
import {
  fromLabel,
  matchLabel,
  nextIfAdvance,
  placements,
  roundWeek,
  teamPath,
  type BracketFrom,
  type BracketMatch,
  type Kind,
  type PathState,
} from "@/lib/bracket";
import { fmtPts, inSentence, ordinal, type Team } from "@/lib/league";
import { useLeague, useLosersBracket, useMatchupWeeks, useNflState, useWinnersBracket } from "@/lib/sleeper";
import { Avatar, Card, SectionTitle } from "./ui";

/** Brackets, live points and the current week; `active` is true only once Sleeper has a playoff bracket to show. */
export function usePlayoffs() {
  const league = useLeague();
  const winners = useWinnersBracket();
  const losers = useLosersBracket();
  const nfl = useNflState();

  const start = Number(league.data?.settings.playoff_week_start ?? 0);
  const week = nfl.data?.week ?? 0;
  const rounds = Math.max(0, ...(winners.data ?? []).map((m) => m.r), ...(losers.data ?? []).map((m) => m.r));
  // Only weeks that have started have points worth fetching.
  const weeks = start && week ? Array.from({ length: rounds }, (_, i) => start + i).filter((w) => w <= week) : [];
  const matchups = useMatchupWeeks(weeks);

  const status = league.data?.status;
  const active = (status === "post_season" || status === "complete") && !!winners.data?.length;
  return {
    active,
    start,
    week,
    winners: winners.data ?? [],
    losers: losers.data ?? [],
    points: matchups.data,
    loading: !league.data || !winners.data || !losers.data || !nfl.data,
  };
}

type Playoffs = ReturnType<typeof usePlayoffs>;

const pointsFor = (p: Playoffs, rosterId: number | null, week: number) =>
  rosterId == null ? undefined : p.points?.get(week)?.find((m) => m.roster_id === rosterId)?.points;

export function PlayoffSections({ playoffs, byRoster, me }: { playoffs: Playoffs; byRoster: Map<number, Team>; me: number | null }) {
  const teams = byRoster.size;
  return (
    <>
      {me != null && <PathCard playoffs={playoffs} byRoster={byRoster} me={me} />}

      <section className="mb-10">
        <SectionTitle aside={`Weeks ${playoffs.start}–${playoffs.start + maxRound(playoffs.winners) - 1}`}>Championship bracket</SectionTitle>
        <Rounds kind="winners" bracket={playoffs.winners} playoffs={playoffs} byRoster={byRoster} me={me} teams={teams} />
      </section>

      {playoffs.losers.length > 0 && (
        <section className="mb-10">
          <SectionTitle aside="losers advance">Toilet Bowl</SectionTitle>
          <p className="mb-4 max-w-prose text-sm text-muted">
            The bottom four, playing for their dignity. Lose and you move on. Lose the last one and you finish{" "}
            {ordinal(teams)}, which everyone will remember.
          </p>
          <Rounds kind="losers" bracket={playoffs.losers} playoffs={playoffs} byRoster={byRoster} me={me} teams={teams} />
        </section>
      )}
    </>
  );
}

const maxRound = (b: BracketMatch[]) => Math.max(1, ...b.map((m) => m.r));

function Rounds({
  kind,
  bracket,
  playoffs,
  byRoster,
  me,
  teams,
}: {
  kind: Kind;
  bracket: BracketMatch[];
  playoffs: Playoffs;
  byRoster: Map<number, Team>;
  me: number | null;
  teams: number;
}) {
  const last = maxRound(bracket);
  const rounds = Array.from({ length: last }, (_, i) => i + 1);
  return (
    <div className={`grid gap-6 ${last === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
      {rounds.map((r) => {
        const week = roundWeek(r, playoffs.start);
        const games = bracket.filter((m) => m.r === r).sort((a, b) => (a.p ?? 0) - (b.p ?? 0) || a.m - b.m);
        const decided = games.every((m) => m.w != null);
        const status = decided ? "Final" : week === playoffs.week ? "Live" : week < playoffs.week ? "Scoring" : `Week ${week}`;
        return (
          <div key={r}>
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <h3 className="font-display text-lg font-semibold">
                {kind === "losers" ? `Round ${r}` : r === last ? "Finals" : r === last - 1 ? "Semifinals" : `Round ${r}`}
              </h3>
              <span
                className={`smallcaps rounded-full px-2 py-0.5 ${
                  status === "Live" ? "bg-brick text-white" : status === "Final" ? "bg-ink/80 text-paper" : "text-muted"
                }`}
              >
                {status === "Live" ? (
                  <>
                    <span aria-hidden className="mr-1.5 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-white align-middle" />
                    Live · week {week}
                  </>
                ) : (
                  status
                )}
              </span>
            </div>
            <ul className="space-y-3">
              {games.map((m) => (
                <li key={m.m}>
                  <MatchCard kind={kind} match={m} bracket={bracket} playoffs={playoffs} byRoster={byRoster} me={me} teams={teams} last={last} />
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function MatchCard({
  kind,
  match,
  bracket,
  playoffs,
  byRoster,
  me,
  teams,
  last,
}: {
  kind: Kind;
  match: BracketMatch;
  bracket: BracketMatch[];
  playoffs: Playoffs;
  byRoster: Map<number, Team>;
  me: number | null;
  teams: number;
  last: number;
}) {
  const week = roundWeek(match.r, playoffs.start);
  const name = (id: number) => inSentence(byRoster.get(id)?.name ?? `Team ${id}`);
  const p1 = pointsFor(playoffs, match.t1, week);
  const p2 = pointsFor(playoffs, match.t2, week);
  const places = match.w != null ? placements(kind, match, teams) : undefined;

  const side = (t: number | null, from: BracketFrom | undefined, pts: number | undefined, other: number | undefined) => {
    if (t == null) {
      return (
        <div className="flex min-h-11 items-center px-3 text-sm italic text-muted">
          {from ? fromLabel(kind, from, bracket, name) : "TBD"}
        </div>
      );
    }
    const team = byRoster.get(t);
    const ahead = pts != null && other != null && pts > other;
    let tag: string | undefined;
    if (match.w != null) {
      if (places) tag = places.w === 1 && t === match.w ? "Champion" : t === match.w && places.w === teams ? "Last place" : undefined;
      else if (kind === "losers" && t === match.w) tag = "sinks";
    }
    return (
      <Link
        href={`/team/${t}`}
        className={`flex min-h-11 items-center gap-2.5 px-3 py-1.5 transition hover:bg-paper/70 ${t === me ? "bg-gold-soft/70" : ""}`}
      >
        <Avatar src={team?.avatar ?? null} name={team?.name ?? "?"} size={26} />
        <span className={`min-w-0 flex-1 truncate ${ahead ? "font-bold" : "font-medium"}`}>{team?.name ?? `Team ${t}`}</span>
        {tag && (
          <span className={`smallcaps shrink-0 rounded px-1.5 py-0.5 ${tag === "Champion" ? "bg-gold-ink text-white" : "bg-brick-soft text-brick"}`}>
            {tag}
          </span>
        )}
        <span className={`w-14 shrink-0 text-right tabular-nums ${ahead ? "font-bold" : "text-muted"}`}>
          {pts != null ? fmtPts(pts) : ""}
        </span>
      </Link>
    );
  };

  return (
    <Card className="overflow-hidden">
      {match.p != null && (
        <div className="smallcaps border-b border-rule bg-paper/60 px-3 py-1.5 text-muted">{matchLabel(kind, match, last, teams)}</div>
      )}
      <div className="divide-y divide-rule/70">
        {side(match.t1, match.t1_from, p1, p2)}
        {side(match.t2, match.t2_from, p2, p1)}
      </div>
    </Card>
  );
}

function PathCard({ playoffs, byRoster, me }: { playoffs: Playoffs; byRoster: Map<number, Team>; me: number }) {
  const teams = byRoster.size;
  const path = useMemo(
    () => teamPath(me, { winners: playoffs.winners, losers: playoffs.losers }, playoffs.week, playoffs.start, teams),
    [me, playoffs.winners, playoffs.losers, playoffs.week, playoffs.start, teams]
  );
  if (!path) return null;
  const team = byRoster.get(me);
  const name = (id: number) => inSentence(byRoster.get(id)?.name ?? `Team ${id}`);
  // "Winner of X" -> "the winner of X" when it sits mid-sentence
  const mid = (s: string) => (/^(Winner|Loser) of /.test(s) ? `the ${s[0].toLowerCase()}${s.slice(1)}` : s);
  const bracket = path.kind === "winners" ? playoffs.winners : playoffs.losers;
  const last = maxRound(bracket);
  const label = matchLabel(path.kind, path.match, last, teams);

  const opponentOf = (s: PathState) => {
    const m = s.match;
    const mineIsT1 = m.t1 === me;
    const id = mineIsT1 ? m.t2 : m.t1;
    const from = mineIsT1 ? m.t2_from : m.t1_from;
    return { id, text: id != null ? name(id) : from ? fromLabel(s.kind, from, bracket, name) : "TBD" };
  };

  let tone: "alive" | "toilet" | "done" = path.kind === "winners" ? "alive" : "toilet";
  let headline: string;
  let detail: string;
  let score: { mine?: number; theirs?: number; opp?: number | null } | undefined;

  if (path.state === "done") {
    tone = path.place === 1 ? "alive" : "done";
    headline =
      path.place === 1 ? "Champions." : path.place === teams ? `Finished ${ordinal(teams)}. Dead last.` : `Season over: finished ${ordinal(path.place)}.`;
    detail =
      path.place === 1
        ? "Insufferable for a full year, and you’ve earned every minute of it."
        : path.place === teams
          ? "The Toilet Bowl has claimed you. The group chat will not let this go."
          : path.place <= 3
            ? "So close. The rookie draft is where you get even."
            : "Not the year. The rookie draft is coming, so make it count.";
  } else {
    const opp = opponentOf(path);
    const week = path.state === "playing" ? playoffs.week : path.week;
    if (path.state === "playing") {
      score = { mine: pointsFor(playoffs, me, week), theirs: pointsFor(playoffs, opp.id, week), opp: opp.id };
      headline = `${label}: you vs ${mid(opp.text)}`;
    } else {
      const hadBye = path.kind === "winners" && !bracket.some((m) => m.r === 1 && (m.t1 === me || m.t2 === me));
      headline = hadBye ? "First-round bye. Feet up." : `${label} in week ${week}`;
    }
    const next = nextIfAdvance(path.kind, path.match, bracket);
    const nextLabel = next ? matchLabel(path.kind, next, last, teams) : undefined;
    if (path.kind === "winners") {
      if (path.match.p === 1) detail = "Win this and you’re the champion. No pressure.";
      else if (path.match.p) detail = `Playing for ${ordinal(path.match.p)} place. A moral victory is still a victory.`;
      else if (path.state === "waiting") detail = `You play ${mid(opp.text)} in week ${week}.`;
      else detail = nextLabel ? `Win and you’re in the ${nextLabel === "Championship" ? "championship" : nextLabel.toLowerCase()}.` : "Win and you move on.";
    } else if (path.match.p === 1) {
      detail = `Lose this and you finish ${ordinal(teams)}. Everyone will remember.`;
    } else if (path.match.p) {
      detail = `Playing for ${ordinal(teams - path.match.p)} place, far from the trophy.`;
    } else {
      detail =
        path.state === "waiting"
          ? `Toilet Bowl, week ${week}, vs ${mid(opp.text)}.`
          : "Toilet Bowl rules: lose and you move on, which is the wrong direction.";
    }
  }

  const bg = tone === "alive" ? "bg-field" : tone === "toilet" ? "bg-brick" : "bg-ink";
  return (
    <section
      aria-label="Your playoff path"
      className={`relative mb-8 animate-rise overflow-hidden rounded-2xl ${bg} p-5 text-paper shadow-[0_18px_40px_-24px_rgba(23,21,15,0.8)] sm:p-6`}
    >
      <div aria-hidden className="absolute inset-0 opacity-[0.12] [background:repeating-linear-gradient(90deg,#fff_0_1px,transparent_1px_10%)]" />
      <div className="relative flex items-center gap-3">
        <Avatar src={team?.avatar ?? null} name={team?.name ?? "?"} size={44} className="ring-2 ring-paper/40" />
        <div className="min-w-0 text-sm text-paper/80">
          <div className="font-semibold text-paper [overflow-wrap:anywhere]">{team?.name}</div>
          {tone === "toilet" ? "Toilet Bowl" : path.state === "done" ? "Final result" : "Still alive"}
        </div>
      </div>
      <h2 className="relative mt-4 font-display text-2xl font-bold italic leading-tight [overflow-wrap:anywhere]">{headline}</h2>
      {score && score.mine != null && (
        <div className="relative mt-3 flex items-baseline gap-3 font-display text-4xl font-semibold tabular-nums">
          <span>{fmtPts(score.mine)}</span>
          <span className="text-xl text-paper/70">to</span>
          <span className="text-paper/85">{score.theirs != null ? fmtPts(score.theirs) : "–"}</span>
        </div>
      )}
      <p className="relative mt-3 text-paper/90">{detail}</p>
      {score?.opp != null && (
        <Link href={`/team/${score.opp}`} className="relative mt-3 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
          Scout {inSentence(name(score.opp))}
        </Link>
      )}
    </section>
  );
}
