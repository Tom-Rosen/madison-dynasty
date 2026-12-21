"use client";
import { useEffect, useRef, useState } from "react";

type Total = { team: { rosterId: number; name: string }; n: number; split: number[] }; // split: picks per season, in `seasons` order

const S = 360; // drawing size; the svg scales down to fit a phone
const C = S / 2;
const OUTER = 170;
const STEP = 13; // ring pitch: 10px stroke + 3px gap
const SHADE = [1, 0.7, 0.45]; // nearest draft brightest
const GAP = 0.6; // between a ring's seasons, in percent of the circle
const MS = 1100;
const SWEEP = 75; // the rings run three quarters of the way round; the open quarter holds the names

/** Picks held as concentric rings, most picks outermost, split by draft year, each with a gold tick where a team started. Rings sweep in when scrolled into view. */
export function PicksRings({ totals, seasons, baseline, me }: { totals: Total[]; seasons: string[]; baseline: number; me?: number | null }) {
  const box = useRef<SVGSVGElement>(null);
  const [shown, setShown] = useState(false);
  const [hot, setHot] = useState<number>();
  const total = totals.reduce((a, t) => a + t.n, 0);
  const [count, setCount] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(true);
      setCount(total);
      return;
    }
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      setShown(true);
      // count up alongside the sweep, easing out like the rings
      const t0 = performance.now();
      const tick = (t: number) => {
        const k = Math.min(1, (t - t0) / MS);
        setCount(Math.round(total * (1 - (1 - k) ** 3)));
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      let raf = requestAnimationFrame(tick);
      cleanup = () => cancelAnimationFrame(raf);
    }, { threshold: 0.35 });
    let cleanup = () => {};
    io.observe(el);
    return () => {
      io.disconnect();
      cleanup();
    };
  }, [total]);

  const max = Math.max(...totals.map((t) => t.n), baseline, 1);
  const share = (n: number) => (n / max) * SWEEP; // percent of a full circle
  const focus = totals.find((t) => t.team.rosterId === hot);
  const yrs = (split: number[]) => split.map((k, j) => `${k} in ${seasons[j]}`).join(", ");
  const label = `Picks held: ${totals.map((t) => `${t.team.name} ${t.n} (${yrs(t.split)})`).join("; ")}. Every team started with ${baseline}.`;

  return (
    <div className="mx-auto max-w-[400px]">
      <svg ref={box} viewBox={`0 0 ${S} ${S}`} role="img" aria-label={label} className="h-auto w-full overflow-visible" onPointerLeave={() => setHot(undefined)}>
        {totals.map((t, i) => {
          const { team, n } = t;
          const r = OUTER - i * STEP;
          const color = n > baseline ? "var(--color-field)" : n < baseline ? "var(--color-brick)" : "var(--color-muted)";
          const tick = ((share(baseline) / 100) * 360 - 90) * (Math.PI / 180);
          const dim = hot != null && hot !== team.rosterId;
          const mine = team.rosterId === me;
          return (
            <g
              key={team.rosterId}
              className="cursor-pointer transition-opacity duration-200"
              style={{ opacity: dim ? 0.3 : 1 }}
              onPointerEnter={() => setHot(team.rosterId)}
              onClick={() => setHot(hot === team.rosterId ? undefined : team.rosterId)}
            >
              {/* track, then the bar; both start at 12 o'clock and run clockwise */}
              <circle cx={C} cy={C} r={r} fill="none" stroke="var(--color-ink)" strokeOpacity="0.07" strokeWidth="10" pathLength={100} strokeDasharray={`${SWEEP} 100`} strokeLinecap="round" transform={`rotate(-90 ${C} ${C})`} />
              {/* one segment per season, drawn in order so the sweep reads as one bar */}
              {t.split.map((k, j) => {
                if (!k) return null;
                const from = share(t.split.slice(0, j).reduce((x, y) => x + y, 0));
                const len = Math.max(0.1, share(k) - (j < t.split.length - 1 && t.split.slice(j + 1).some(Boolean) ? GAP : 0));
                const whole = share(n) || 1;
                return (
                  <circle
                    key={j}
                    cx={C}
                    cy={C}
                    r={r}
                    fill="none"
                    stroke={color}
                    strokeOpacity={SHADE[j] ?? 0.3}
                    strokeWidth="10"
                    pathLength={100}
                    transform={`rotate(-90 ${C} ${C})`}
                    strokeDasharray={`${shown ? len : 0} 100`}
                    strokeDashoffset={-from}
                    style={{ transition: `stroke-dasharray ${(MS * share(k)) / whole}ms linear ${i * 70 + (MS * from) / whole}ms` }}
                  />
                );
              })}
              <line
                x1={C + (r - 7) * Math.cos(tick)}
                y1={C + (r - 7) * Math.sin(tick)}
                x2={C + (r + 7) * Math.cos(tick)}
                y2={C + (r + 7) * Math.sin(tick)}
                stroke="var(--color-gold)"
                strokeWidth="2"
                strokeLinecap="round"
                style={{ opacity: shown ? 1 : 0, transition: `opacity 400ms ${600 + i * 70}ms` }}
              />
              <text x={C - 10} y={C - r} dy="0.35em" textAnchor="end" className={`text-[11px] ${mine ? "fill-ink font-semibold" : "fill-muted font-medium"}`}>
                {team.name.length > 22 ? `${team.name.slice(0, 21)}…` : team.name}
                <tspan dx="6" className="fill-ink font-semibold tabular-nums">{n}</tspan>
              </text>
            </g>
          );
        })}
        <text x={C} y={C + 4} textAnchor="middle" className="fill-ink font-display text-[34px] font-semibold tabular-nums">
          {focus ? focus.n : count}
        </text>
        <text x={C} y={C + 24} textAnchor="middle" className="fill-muted text-[11px]">
          {focus ? (focus.n === baseline ? "even" : `${Math.abs(focus.n - baseline)} ${focus.n > baseline ? "over" : "under"}`) : "picks in all"}
        </text>
        {focus && (
          <text x={C} y={C + 40} textAnchor="middle" className="fill-muted text-[11px] tabular-nums">
            {focus.split.join(" · ")}
          </text>
        )}
      </svg>
      <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted" aria-hidden>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-field" />More than {baseline}</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-brick" />Fewer</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-0.5 rounded bg-gold" />Where everyone started</span>
        <span className="flex basis-full items-center justify-center gap-3">
          {seasons.map((yr, j) => (
            <span key={yr} className="flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm bg-ink" style={{ opacity: SHADE[j] ?? 0.3 }} />
              {yr}
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}
