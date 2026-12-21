"use client";
import Link from "next/link";
import { fmtPts, ordinal, record, useHistory, useTeams } from "@/lib/league";
import { managerAnchor } from "./meet-the-managers";
import { managerCareer } from "@/lib/stats";
import { Card, SectionTitle } from "./ui";

/** Career card for whoever manages a team: trophies, record, scoring extremes and every season's finish. */
export function ManagerFile({ ownerId }: { ownerId: string }) {
  const { seasons, error, isLoading } = useHistory();
  const { teams } = useTeams();
  const username = teams?.find((t) => t.roster.owner_id === ownerId)?.owner;
  if (error)
    return (
      <Card className="p-4 sm:p-5">
        <SectionTitle>Career</SectionTitle>
        <p className="text-sm text-muted">Career stats are napping: Sleeper didn’t send the past seasons. The rest of this page is live.</p>
      </Card>
    );
  if (isLoading || !seasons) return <div className="skeleton h-48" aria-busy="true" aria-label="Loading career" />;
  const c = managerCareer(seasons, ownerId);
  if (!c.years.length) return null;
  const week = (x: typeof c.best) => (x ? `${x.g.season} · wk ${x.g.week}` : "");

  return (
    <Card className="p-4 sm:p-5">
      <SectionTitle aside={`${c.years.length} ${c.years.length === 1 ? "season" : "seasons"} on Sleeper`}>Career</SectionTitle>
      <div className="flex flex-wrap gap-1.5">
        {c.titles.map((s) => (
          <span key={s} className="rounded-md bg-gold px-2.5 py-1 text-xs font-semibold text-ink">Champion {s}</span>
        ))}
        {c.lasts.map((s) => (
          <span key={s} className="rounded-md bg-brick px-2.5 py-1 text-xs font-semibold text-paper">Last place {s}</span>
        ))}
        {!c.titles.length && !c.lasts.length && <p className="text-sm text-muted">No hardware yet, good or bad. The cabinet is waiting.</p>}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <Stat label="Regular season" value={record({ wins: c.reg.w, losses: c.reg.l, ties: c.reg.t })} />
        <Stat label="Points a week" value={fmtPts(c.ppg)} note={`swings ±${fmtPts(c.swing)}`} />
        {c.best && <Stat label="Best week" value={fmtPts(c.best.me.pts)} note={week(c.best)} />}
        {c.worst && <Stat label="Worst week" value={fmtPts(c.worst.me.pts)} note={week(c.worst)} />}
      </dl>
      <ol className="mt-4 space-y-1 border-t border-rule pt-3 text-sm">
        {c.years.map((y) => (
          <li key={y.season} className="flex gap-3">
            <span className="w-10 shrink-0 font-semibold tabular-nums">{y.season}</span>
            <span className="text-pretty text-muted">
              {y.reg ? `${ordinal(y.reg.rank)} in the regular season` : "No games yet"}
              {y.place ? (
                <>
                  {" · "}
                  <span className={y.place === 1 ? "font-semibold text-gold-ink" : y.place === y.teams ? "font-semibold text-brick" : "text-ink"}>
                    {y.place === 1 ? "champion" : y.place === y.teams ? "dead last" : `finished ${ordinal(y.place)}`}
                  </span>
                </>
              ) : (
                y.reg && " · still playing it out"
              )}
            </span>
          </li>
        ))}
      </ol>
      {username && (
        <Link
          href={`/teams/#${managerAnchor(username)}`}
          // Already on Teams: set the hash natively so Meet the Managers hears a hashchange (Next's pushState fires none)
          onClick={(e) => {
            if (!/\/teams\/?$/.test(location.pathname)) return;
            e.preventDefault();
            const hash = `#${managerAnchor(username)}`;
            if (location.hash === hash) window.dispatchEvent(new HashChangeEvent("hashchange"));
            else location.hash = hash;
          }}
          className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
          Open the full manager file
        </Link>
      )}
    </Card>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="smallcaps text-muted">{label}</dt>
      <dd className="font-display text-xl font-semibold tabular-nums">{value}</dd>
      {note && <dd className="text-xs text-muted">{note}</dd>}
    </div>
  );
}
