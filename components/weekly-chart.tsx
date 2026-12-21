"use client";
import { useEffect, useRef, useState } from "react";
import { fmtPts, useHistory } from "@/lib/league";
import { Card, SectionTitle, Segmented } from "./ui";

const H = 180;
const PAD = { l: 34, r: 8, t: 10, b: 22 };

/** A season week by week: the team's score as a filled area, the league average as a dashed line. Follows the manager, since roster ids can change between seasons. */
export function WeeklyChart({ owner }: { owner: string }) {
  const { seasons } = useHistory();
  const theirs = (seasons ?? []).filter((x) => [...x.owner.values()].includes(owner)).sort((a, b) => Number(b.season) - Number(a.season));
  const [chosen, setChosen] = useState<string>();
  const s = theirs.find((x) => x.season === chosen) ?? theirs[0];
  // drawn at its real width, so the 11px labels stay 11px on a phone
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [s]); // the loading placeholder and the chart are different elements
  if (!s) return <div ref={box} className="skeleton h-52" aria-busy="true" aria-label="Loading weekly scores" />;

  const rosterId = [...s.owner].find(([, o]) => o === owner)?.[0];
  const weeks = Array.from({ length: s.lastWeek }, (_, i) => i + 1)
    .map((week) => {
      const list = s.weeks.get(week) ?? [];
      const mine = list.find((m) => m.roster_id === rosterId);
      return mine && list.length ? { week, pts: mine.points, avg: list.reduce((a, m) => a + m.points, 0) / list.length } : null;
    })
    .filter((w) => w !== null);
  const picker = theirs.length > 1 && (
    <Segmented label="Season" display value={s.season} onChange={setChosen} options={theirs.map((x) => [x.season, x.season] as const)} className="mb-3" />
  );
  if (weeks.length < 2)
    return (
      <Card className="p-4 sm:p-5">
        <SectionTitle>Week by week</SectionTitle>
        {picker}
        <p className="text-sm text-muted">Not enough games yet in {s.season} to draw a line.</p>
      </Card>
    );

  const vals = weeks.flatMap((w) => [w.pts, w.avg]);
  const lo = Math.floor(Math.min(...vals) / 20) * 20;
  const hi = Math.ceil(Math.max(...vals) / 20) * 20;
  const x = (week: number) => PAD.l + ((week - weeks[0].week) / (weeks[weeks.length - 1].week - weeks[0].week)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo || 1)) * (H - PAD.t - PAD.b);
  const line = (k: "pts" | "avg") => weeks.map((w) => `${x(w.week)},${y(w[k])}`).join(" ");
  const area = `${x(weeks[0].week)},${y(lo)} ${line("pts")} ${x(weeks[weeks.length - 1].week)},${y(lo)}`;
  const above = weeks.filter((w) => w.pts >= w.avg).length;
  const label = `${s.season} weekly scores: above the league average in ${above} of ${weeks.length} weeks. ` + weeks.map((w) => `Week ${w.week}: ${fmtPts(w.pts)}, average ${fmtPts(w.avg)}`).join("; ");
  const playoffs = s.playoffStart <= weeks[weeks.length - 1].week ? x(s.playoffStart) - (x(2) - x(1)) / 2 : null;

  return (
    <Card className="p-4 sm:p-5">
      <SectionTitle aside={`Above average ${above} of ${weeks.length} weeks`}>Week by week</SectionTitle>
      {picker}
      <div className="mb-2 flex gap-4 text-xs text-muted" aria-hidden>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-brick/40 ring-1 ring-brick" />This team</span>
        <span className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-muted" />League average</span>
      </div>
      <div ref={box}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block overflow-visible">
        {[lo, (lo + hi) / 2, hi].map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="var(--color-rule)" />
            <text x={PAD.l - 6} y={y(v)} dy="0.32em" textAnchor="end" className="fill-muted text-[11px] tabular-nums">{Math.round(v)}</text>
          </g>
        ))}
        {playoffs != null && (
          <g>
            <line x1={playoffs} x2={playoffs} y1={PAD.t} y2={H - PAD.b} stroke="var(--color-gold)" strokeDasharray="3 3" />
            <text x={playoffs + 4} y={PAD.t + 9} className="fill-gold-ink text-[11px]">Playoffs</text>
          </g>
        )}
        <polygon points={area} fill="var(--color-brick)" fillOpacity="0.22" />
        <polyline points={line("pts")} fill="none" stroke="var(--color-brick)" strokeWidth="2" strokeLinejoin="round" />
        <polyline points={line("avg")} fill="none" stroke="var(--color-muted)" strokeWidth="1.5" strokeDasharray="5 4" />
        {weeks.map((w) => (
          <g key={w.week}>
            <circle cx={x(w.week)} cy={y(w.pts)} r="3" fill={w.pts >= w.avg ? "var(--color-field)" : "var(--color-brick)"}>
              <title>{`Week ${w.week}: ${fmtPts(w.pts)} (league average ${fmtPts(w.avg)})`}</title>
            </circle>
            <text x={x(w.week)} y={H - 6} textAnchor="middle" className="fill-muted text-[11px] tabular-nums">{w.week}</text>
          </g>
        ))}
      </svg>
      </div>
      <p className="mt-1 text-xs text-muted">A green dot means the team beat the league average that week.</p>
    </Card>
  );
}
