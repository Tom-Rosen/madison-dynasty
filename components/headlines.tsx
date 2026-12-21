"use client";
import Link from "next/link";
import { useMemo } from "react";
import { LEAGUE_ID } from "@/lib/config";
import { useGrades, useHistory, useTeams } from "@/lib/league";
import { headlines, type Headline } from "@/lib/news";
import { useTransactions } from "@/lib/sleeper";

/** The News tab's story cards. The week recap leads full width; the rest fill a two-column grid. */
export function Headlines() {
  const { seasons, players, error } = useHistory();
  const { byRoster } = useTeams();
  const { data: txs } = useTransactions();
  const grades = useGrades(txs);

  const news = useMemo(() => {
    const season = seasons?.find((s) => s.leagueId === LEAGUE_ID);
    if (!season || !seasons || !players || !byRoster.size) return undefined;
    const moves = grades && txs && {
      trades: txs.flatMap((t) => (grades.trades.has(t.transaction_id) ? [{ t, g: grades.trades.get(t.transaction_id)! }] : [])),
      pickups: txs.flatMap((t) => {
        const g = grades.pickups.get(t.transaction_id);
        return g ? [{ t, rid: g.rid, started: g.started }] : [];
      }),
    };
    return headlines(season, seasons, players, (rid) => byRoster.get(rid)?.name ?? "Somebody", moves);
  }, [seasons, players, byRoster, grades, txs]);

  if (error) return null; // the stories are extras; the bracket and table above still load
  if (!news)
    return (
      <div aria-busy="true" aria-label="Loading the news">
        <div className="skeleton h-28" />
        <div className="mt-6 grid grid-cols-1 gap-x-8 gap-y-6 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-20" />
          ))}
        </div>
      </div>
    );
  if (!news.length) return null;
  const [lead, ...rest] = news;
  return (
    <div>
      <Story h={lead} lead />
      {rest.length > 0 && (
        <div className="grid grid-cols-1 gap-x-10 md:grid-cols-2 [&>*]:min-w-0">
          {rest.map((h) => (
            <Story key={h.key} h={h} />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * One story, set like a newspaper: headline, a paragraph, then a short line saying what it's about.
 * The lead runs large across the full width; the rest share ruled columns.
 */
function Story({ h, lead = false }: { h: Headline; lead?: boolean }) {
  const inner = (
    <>
      <h3
        className={`font-display font-semibold tracking-tight text-balance [overflow-wrap:anywhere] ${
          lead ? "text-3xl leading-[1.05] sm:text-4xl" : "text-xl leading-tight"
        } ${h.href ? "decoration-brick/50 decoration-2 underline-offset-4 group-hover:underline" : ""}`}
      >
        {h.title}
      </h3>
      <p className={`mt-2 max-w-prose text-muted text-pretty ${lead ? "text-base sm:text-lg" : "text-sm"}`}>{h.body}</p>
      <p className="smallcaps mt-3 text-muted">
        {h.tag}
        {h.href && (
          <span aria-hidden className="ml-1.5 inline-block text-muted transition-transform group-hover:translate-x-0.5">
            →
          </span>
        )}
      </p>
    </>
  );
  const cls = `group block animate-rise border-rule ${lead ? "border-b pb-6 pt-2" : "border-b py-5"}`;
  return h.href ? (
    <Link href={h.href} className={cls}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}
