"use client";
import Link from "next/link";
import { useMemo } from "react";
import { Card } from "./ui";
import { LEAGUE_ID } from "@/lib/config";
import { useGrades, useHistory, useTeams } from "@/lib/league";
import { headlines, type Headline } from "@/lib/news";
import { useTransactions } from "@/lib/sleeper";

/** The News tab's story cards. The week recap leads full width; the rest fill a two-column grid. */
export function Headlines() {
  const { seasons, players } = useHistory();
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

  if (!news)
    return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2" aria-label="Loading the news">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`h-32 animate-pulse rounded-2xl bg-rule/40 ${i === 0 ? "md:col-span-2" : ""}`} />
        ))}
      </div>
    );
  if (!news.length) return null;
  return (
    // A lone last card (the lead takes the first row) spans the row instead of leaving a gap
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 [&>*]:min-w-0 md:[&>*:last-child:nth-child(even)]:col-span-2">
      {news.map((h, i) => (
        <Story key={h.key} h={h} lead={i === 0} delay={Math.min(i, 6) * 40} />
      ))}
    </div>
  );
}

function Story({ h, lead, delay }: { h: Headline; lead: boolean; delay: number }) {
  const body = (
    <Card className={`flex h-full gap-4 p-4 transition sm:p-5 ${h.href ? "group-hover:border-ink/30 group-hover:bg-card" : ""} ${lead ? "sm:p-6" : ""}`}>
      <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-paper ${lead ? "h-14 w-14 text-3xl" : "h-11 w-11 text-2xl"}`}>
        {h.emoji}
      </span>
      <div className="min-w-0 flex-1">
        <div className="smallcaps text-brick">{h.tag}</div>
        <h3 className={`mt-0.5 font-display font-semibold leading-tight tracking-tight [overflow-wrap:anywhere] ${lead ? "text-2xl sm:text-3xl" : "text-xl"}`}>{h.title}</h3>
        <p className={`mt-1.5 text-muted ${lead ? "text-base" : "text-sm"}`}>{h.body}</p>
      </div>
      {h.href && (
        <span aria-hidden className="hidden self-center text-lg text-muted transition sm:block group-hover:translate-x-1 group-hover:text-ink">
          →
        </span>
      )}
    </Card>
  );
  const cls = `animate-rise ${lead ? "md:col-span-2" : ""}`;
  return h.href ? (
    <Link href={h.href} className={`group block ${cls}`} style={{ animationDelay: `${delay}ms` }}>
      {body}
    </Link>
  ) : (
    <div className={cls} style={{ animationDelay: `${delay}ms` }}>
      {body}
    </div>
  );
}
