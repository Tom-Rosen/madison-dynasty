"use client";
import Link from "next/link";
import { Fragment } from "react";
import { useIdentity } from "@/components/identity";
import { Avatar, Card, ErrorCard, Loading, PageHeader } from "@/components/ui";
import { ordinal, record, useTeams, type Team } from "@/lib/league";

const fmt = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export default function Standings() {
  const { me } = useIdentity();
  const { league, teams, error, isLoading } = useTeams();

  if (error) return <ErrorCard error={error} />;
  if (isLoading || !teams || !league) return <Loading rows={10} />;

  const mine = teams.find((t) => t.rosterId === me);
  const maxPf = Math.max(...teams.map((t) => t.pf), 1);
  const playoffTeams = Number(league.settings.playoff_teams ?? 0);

  return (
    <>
      <PageHeader kicker={`${league.season} season`} title="Standings">
        Ranked by wins, then points for.
      </PageHeader>

      {mine && <MyTeamCard team={mine} />}

      <Card className="overflow-hidden">
        <div className="grid grid-cols-[2rem_1fr_auto] items-center gap-x-3 border-b border-rule px-4 py-2.5 sm:grid-cols-[2.5rem_1fr_5rem_6rem_6rem] sm:px-6">
          <span className="smallcaps text-muted">#</span>
          <span className="smallcaps text-muted">Team</span>
          <span className="smallcaps text-right text-muted"><span className="sm:hidden">W–L · PF</span><span className="hidden sm:inline">W–L</span></span>
          <span className="smallcaps hidden text-right text-muted sm:block">PF</span>
          <span className="smallcaps hidden text-right text-muted sm:block">PA</span>
        </div>
        <ol>
          {teams.map((t, i) => (
            <Fragment key={t.rosterId}>
              {playoffTeams > 0 && i === playoffTeams && (
                <li aria-hidden className="flex items-center gap-3 px-4 py-1 sm:px-6">
                  <span className="h-px flex-1 border-t border-dashed border-brick/60" />
                  <span className="smallcaps text-[10px] text-brick">Playoff line</span>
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
                  <span className={`font-display text-2xl font-bold italic ${t.rank <= 3 ? "text-brick" : "text-ink/40"}`}>{t.rank}</span>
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
    </>
  );
}

function MyTeamCard({ team }: { team: Team }) {
  return (
    <Link
      href={`/team/${team.rosterId}`}
      className="group relative mb-6 block animate-rise overflow-hidden rounded-2xl bg-field p-5 text-paper shadow-[0_18px_40px_-24px_rgba(31,74,54,0.9)] sm:p-6"
    >
      <div aria-hidden className="absolute inset-0 opacity-[0.12] [background:repeating-linear-gradient(90deg,#fff_0_1px,transparent_1px_10%)]" />
      <div className="relative flex items-center gap-4">
        <Avatar src={team.avatar} name={team.name} size={56} className="ring-2 ring-paper/40" />
        <div className="min-w-0 flex-1">
          <div className="smallcaps text-paper/60">Your team</div>
          <div className="truncate font-display text-2xl font-bold italic">{team.name}</div>
        </div>
        <span className="text-xl text-paper/60 transition group-hover:translate-x-1 group-hover:text-paper">→</span>
      </div>
      <dl className="relative mt-5 grid grid-cols-3 gap-3 border-t border-paper/20 pt-4">
        {[
          ["Rank", ordinal(team.rank)],
          ["Record", record(team)],
          ["Points for", fmt(team.pf)],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="smallcaps text-[10px] text-paper/60">{k}</dt>
            <dd className="font-display text-2xl font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
    </Link>
  );
}
