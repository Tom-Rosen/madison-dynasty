"use client";
import Link from "next/link";
import { Fragment, useState } from "react";
import { useIdentity } from "@/components/identity";
import { AllTimeStandings } from "@/components/all-time-standings";
import { HeadToHead } from "@/components/head-to-head";
import { Headlines } from "@/components/headlines";
import { PlayoffSections, usePlayoffs } from "@/components/playoffs";
import { Avatar, Card, ErrorCard, Loading, PageHeader, SectionTitle, Segmented, SortButton, useSort } from "@/components/ui";
import { fmtPts as fmt, inSentence, ordinal, record, usePickTable, useTeams, type Team } from "@/lib/league";

export default function Standings() {
  const { me } = useIdentity();
  const { league, teams, error, isLoading } = useTeams();
  const picks = usePickTable();
  const playoffs = usePlayoffs();
  const sorter = useSort<"rank" | "team" | "wl" | "pf" | "pa">("rank", "asc");
  const [tab, setTab] = useState<"news" | "overview">("news");

  if (error) return <ErrorCard error={error} />;
  if (isLoading || !teams || !league || playoffs.loading) return <Loading rows={10} />;

  const mine = teams.find((t) => t.rosterId === me);
  const maxPf = Math.max(...teams.map((t) => t.pf), 1);
  const playoffTeams = Number(league.settings.playoff_teams ?? 0);

  const rows = sorter.apply(teams, {
    rank: (t) => t.rank,
    team: (t) => t.name.toLowerCase(),
    wl: (t) => t.wins + t.ties / 2 - t.losses / 1000, // record, then fewer losses
    pf: (t) => t.pf,
    pa: (t) => t.pa,
  });

  const table = (
      <Card className="overflow-hidden">
        <div className="grid grid-cols-[2rem_1fr_auto] items-center gap-x-3 border-b border-rule px-4 py-2.5 sm:grid-cols-[2.5rem_1fr_5rem_6rem_6rem] sm:px-6">
          <span className="smallcaps text-muted"><SortButton s={sorter} col="rank" first="asc">#</SortButton></span>
          <span className="smallcaps text-muted"><SortButton s={sorter} col="team" first="asc">Team</SortButton></span>
          <span className="smallcaps text-right text-muted">
            <SortButton s={sorter} col="wl">W–L</SortButton>
            <span className="sm:hidden"> · <SortButton s={sorter} col="pf">PF</SortButton></span>
          </span>
          <span className="smallcaps hidden text-right text-muted sm:block"><SortButton s={sorter} col="pf">PF</SortButton></span>
          <span className="smallcaps hidden text-right text-muted sm:block"><SortButton s={sorter} col="pa">PA</SortButton></span>
        </div>
        <ol>
          {rows.map((t, i) => (
            <Fragment key={t.rosterId}>
              {sorter.isDefault && playoffTeams > 0 && i === playoffTeams && (
                <li aria-hidden className="flex items-center gap-3 px-4 py-1 sm:px-6">
                  <span className="h-px flex-1 border-t border-dashed border-brick/60" />
                  <span className="smallcaps text-brick">Playoff line</span>
                  <span className="h-px flex-1 border-t border-dashed border-brick/60" />
                </li>
              )}
              <li
                className="animate-rise"
                style={{ animationDelay: `${i * 35}ms` }}
              >
                <Link
                  href={`/team/${t.rosterId}`}
                  className={`grid grid-cols-[2rem_1fr_auto] items-center gap-x-3 border-b border-rule/70 px-4 py-3 transition last:border-0 hover:bg-paper/70 sm:grid-cols-[2.5rem_1fr_5rem_6rem_6rem] sm:px-6 ${t.rosterId === me ? "bg-gold-soft/70 hover:bg-gold-soft" : ""}`}
                >
                  <span className={`font-display text-2xl font-bold italic ${t.rank <= 3 ? "text-brick" : "text-muted"}`}>{t.rank}</span>
                  <span className="flex min-w-0 items-center gap-3">
                    <Avatar src={t.avatar} name={t.name} size={38} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate font-semibold">{t.name}</span>
                        {t.rosterId === me && <span className="smallcaps shrink-0 rounded bg-ink px-1.5 py-0.5 text-[9px] text-paper">You</span>}
                      </span>
                      <span className="mt-1 block h-1 overflow-hidden rounded-full bg-rule/60" aria-hidden>
                        <span className="block h-full rounded-full bg-field/70" style={{ width: `${(t.pf / maxPf) * 100}%` }} />
                      </span>
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block font-semibold">{record(t)}</span>
                    <span className="block text-xs text-muted sm:hidden">{fmt(t.pf)}</span>
                  </span>
                  <span className="hidden text-right text-sm sm:block">{fmt(t.pf)}</span>
                  <span className="hidden text-right text-sm text-muted sm:block">{fmt(t.pa)}</span>
                </Link>
              </li>
            </Fragment>
          ))}
        </ol>
      </Card>
  );

  const summary = (
    <>
      {inSentence(teams[0].name)} sits on top at {record(teams[0])}. {inSentence(teams[teams.length - 1].name)} is holding everyone up at{" "}
      {record(teams[teams.length - 1])}. Sorted by record, then points for; the bar under each name is points for.
    </>
  );
  const tabs = (
    <Segmented
      label="Choose a view"
      className="mb-6"
      value={tab}
      onChange={setTab}
      options={[["news", "News"], ["overview", "Overview"]] as const}
    />
  );

  if (tab === "overview")
    return (
      <>
        <PageHeader title="Overview">Every season on Sleeper in one table, and every rivalry in one grid. This is where grudges get their numbers.</PageHeader>
        {tabs}
        <div className="space-y-12">
          <AllTimeStandings />
          <HeadToHead />
        </div>
      </>
    );

  const losers = teams.length - playoffTeams;
  return (
    <>
      {playoffs.active ? (
        <PageHeader title="Playoffs">
          {playoffTeams} teams chasing the trophy, {losers} trying not to finish last.
        </PageHeader>
      ) : (
        <PageHeader title="Standings">{summary}</PageHeader>
      )}
      {tabs}

      {playoffs.active ? (
        <PlayoffSections playoffs={playoffs} byRoster={new Map(teams.map((t) => [t.rosterId, t]))} me={me} />
      ) : (
        mine && (
          <MyTeamCard
            team={mine}
            teams={teams}
            playoffTeams={playoffTeams}
            picksHeld={picks.cells?.filter((c) => c.owner === mine.rosterId).length}
            picksStart={picks.seasons && picks.rounds ? picks.seasons.length * picks.rounds : undefined}
          />
        )
      )}

      <section className="mb-10">
        <SectionTitle aside="from this season’s data">Around the league</SectionTitle>
        <Headlines />
      </section>

      <SectionTitle>{playoffs.active ? "Regular season standings" : "This season"}</SectionTitle>
      {playoffs.active && <p className="mb-4 text-sm text-muted">{summary}</p>}
      {table}
    </>
  );
}

// Games behind another team: half the difference in wins plus half the difference in losses.
const gamesBack = (t: Team, leader: Team) => (leader.wins - t.wins + (t.losses - leader.losses)) / 2;

/** One honest, slightly rude sentence about where this team stands. Every claim comes straight from the data. */
function standingJab(team: Team, teams: Team[], playoffTeams: number, picksHeld?: number, picksStart?: number) {
  const pfRank = [...teams].sort((a, b) => b.pf - a.pf).findIndex((t) => t.rosterId === team.rosterId) + 1;
  let line: string;
  if (team.rank === 1) line = "Top of the table. Everyone else is playing for second.";
  else if (pfRank === 1) line = `Most points in the league and still ${ordinal(team.rank)}. The schedule gods hate you.`;
  else if (playoffTeams && team.rank <= playoffTeams) line = "Inside the playoff line. Don’t get comfortable.";
  else if (pfRank === teams.length) line = "Fewest points in the league. At least the rookie draft is fun.";
  else line = "On the outside looking in. There’s always the rookie draft.";

  if (picksHeld == null || picksStart == null || picksHeld === picksStart) return line;
  const diff = Math.abs(picksHeld - picksStart);
  return picksHeld < picksStart
    ? `${line} Also down ${diff} ${diff === 1 ? "pick" : "picks"} from where you started, so it had better be worth it.`
    : `${line} And sitting on ${diff} extra ${diff === 1 ? "pick" : "picks"}, just in case.`;
}

function MyTeamCard({
  team,
  teams,
  playoffTeams,
  picksHeld,
  picksStart,
}: {
  team: Team;
  teams: Team[];
  playoffTeams: number;
  picksHeld?: number;
  picksStart?: number;
}) {
  const gb = gamesBack(team, teams[0]);
  const pfRank = [...teams].sort((a, b) => b.pf - a.pf).findIndex((t) => t.rosterId === team.rosterId) + 1;
  const stats: [string, string, string?][] = [
    ["Games back", team.rank === 1 ? "—" : String(gb), team.rank === 1 ? "you’re the leader" : `behind ${teams[0].name}`],
    ["Scoring", ordinal(pfRank), `${fmt(team.pf)} pts`],
    ["Picks held", picksHeld == null ? "…" : String(picksHeld), picksStart ? `started with ${picksStart}` : undefined],
  ];
  return (
    <Link
      href={`/team/${team.rosterId}`}
      className="group relative mb-6 block animate-rise overflow-hidden rounded-2xl bg-field p-5 text-paper shadow-[0_18px_40px_-24px_rgba(31,74,54,0.9)] sm:p-6"
    >
      <div aria-hidden className="absolute inset-0 opacity-[0.12] [background:repeating-linear-gradient(90deg,#fff_0_1px,transparent_1px_10%)]" />
      <div className="relative flex items-center gap-4">
        <Avatar src={team.avatar} name={team.name} size={56} className="ring-2 ring-paper/40" />
        <div className="min-w-0 flex-1">
          <div className="font-display text-2xl font-bold italic leading-tight [overflow-wrap:anywhere]">{team.name}</div>
          <div className="text-sm text-paper/80">
            Your team · {ordinal(team.rank)} at {record(team)}
          </div>
        </div>
        <span className="text-xl text-paper/70 transition group-hover:translate-x-1 group-hover:text-paper" aria-hidden>→</span>
      </div>
      <p className="relative mt-4 font-display text-lg italic leading-snug text-paper/95">
        {standingJab(team, teams, playoffTeams, picksHeld, picksStart)}
      </p>
      <dl className="relative mt-4 grid grid-cols-3 gap-3 border-t border-paper/20 pt-4">
        {stats.map(([k, v, sub]) => (
          <div key={k} className="min-w-0">
            <dt className="smallcaps text-paper/75">{k}</dt>
            <dd className="font-display text-2xl font-semibold">{v}</dd>
            {sub && <dd className="truncate text-xs text-paper/75">{sub}</dd>}
          </div>
        ))}
      </dl>
    </Link>
  );
}
