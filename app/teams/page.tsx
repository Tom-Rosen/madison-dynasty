"use client";
import { useState } from "react";
import { useIdentity } from "@/components/identity";
import { Avatar, Card, ErrorCard, Loading, PageHeader, SectionTitle } from "@/components/ui";
import { record, useTeams, type Team } from "@/lib/league";
import { MANAGERS, managerFor } from "@/lib/managers";
import { TeamView } from "../team/[id]/team-view";

/** Every team in standings order; tap one to open its roster, picks and manager file. Yours starts open. */
export default function Teams() {
  const { me } = useIdentity();
  const { teams, error, isLoading } = useTeams();
  const [open, setOpen] = useState<Set<number>>(() => new Set(me ? [me] : []));

  if (error) return <ErrorCard error={error} />;
  if (isLoading || !teams) return <Loading />;

  const toggle = (rid: number) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(rid)) next.add(rid);
      return next;
    });

  return (
    <>
      <PageHeader title="Teams">Every roster in the league, in standings order. Open one to see its lineup, bench, picks and manager file.</PageHeader>

      <ul className="border-t border-ink/80">
        {teams.map((t) => (
          <TeamRow key={t.rosterId} team={t} mine={t.rosterId === me} open={open.has(t.rosterId)} onToggle={() => toggle(t.rosterId)} />
        ))}
      </ul>

      <section className="mt-14">
        <SectionTitle aside="more to come">Meet the managers</SectionTitle>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MANAGERS.map((m) => {
            const team = teams.find((t) => t.owner.toLowerCase() === m.username.toLowerCase());
            return (
              <li key={m.username}>
                <Card className={`flex h-full gap-3 p-4 ${team?.rosterId === me ? "ring-2 ring-gold" : ""}`}>
                  <Avatar src={team?.avatar ?? null} name={team?.name ?? m.name} size={48} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <h3 className="font-display text-xl font-bold leading-tight">{m.name}</h3>
                      {m.title && <span className="smallcaps text-brick">{m.title}</span>}
                    </div>
                    <p className="truncate text-sm text-muted">{team ? team.name : `@${m.username}`}</p>
                    <p className="mt-2 text-sm">{m.bio ?? <span className="italic text-muted">Scouting report coming soon.</span>}</p>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

function TeamRow({ team: t, mine, open, onToggle }: { team: Team; mine: boolean; open: boolean; onToggle: () => void }) {
  const panel = `team-${t.rosterId}`;
  const manager = managerFor(t.owner);
  return (
    <li className="border-b border-rule">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panel}
          onClick={onToggle}
          className={`flex min-h-16 w-full items-center gap-3 py-3 text-left transition hover:bg-ink/[0.03] sm:gap-4 ${mine ? "bg-gold-soft/50" : ""}`}
        >
          <span className="w-7 shrink-0 text-right font-display text-lg font-semibold tabular-nums text-muted">{t.rank}</span>
          <Avatar src={t.avatar} name={t.name} size={40} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-display text-xl font-semibold leading-tight sm:text-2xl">{t.name}</span>
            <span className="block truncate text-sm text-muted">
              {manager?.name ?? `@${t.owner}`} · {record(t)}
              {mine && <span className="font-semibold text-ink"> · your team</span>}
            </span>
          </span>
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
            className={`mr-1 shrink-0 text-muted transition-transform duration-200 ${open ? "rotate-180 text-ink" : ""}`}
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </h2>
      {/* Mounted only when open: each team view is a full page of rows */}
      {open && (
        <div id={panel} className="animate-rise pb-8 pt-2">
          <TeamView rosterId={t.rosterId} embedded />
        </div>
      )}
    </li>
  );
}
