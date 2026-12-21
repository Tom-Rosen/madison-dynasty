"use client";
import Link from "next/link";
import { useState } from "react";
import { useIdentity } from "@/components/identity";
import { MeetTheManagers } from "@/components/meet-the-managers";
import { Avatar, ErrorCard, Loading, PageHeader } from "@/components/ui";
import { record, useTeams, type Team } from "@/lib/league";
import { managerFor } from "@/lib/managers";
import { TeamView } from "../team/[id]/team-view";

/** Every team in standings order; tap one to open its roster, picks and career. All start closed, so rivals are a tap away. */
export default function Teams() {
  const { me } = useIdentity();
  const { teams, error, isLoading } = useTeams();
  const [open, setOpen] = useState<Set<number>>(() => new Set());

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
      <PageHeader title="Teams">Every roster in the league, in standings order. Open one to see its lineup, bench, picks and career.</PageHeader>

      <ul className="border-t border-ink/80">
        {teams.map((t) => (
          <TeamRow key={t.rosterId} team={t} mine={t.rosterId === me} open={open.has(t.rosterId)} onToggle={() => toggle(t.rosterId)} />
        ))}
      </ul>

      <MeetTheManagers teams={teams} me={me} />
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
          {/* the team's own page has a link worth dropping in the group chat */}
          <Link href={`/team/${t.rosterId}`} className="mb-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-ink underline underline-offset-4">
            Open {mine ? "your" : "the full"} team page <span aria-hidden>→</span>
          </Link>
          <TeamView rosterId={t.rosterId} embedded />
        </div>
      )}
    </li>
  );
}
