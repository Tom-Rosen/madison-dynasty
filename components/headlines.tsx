"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { LEAGUE_ID } from "@/lib/config";
import { useGrades, useHistory, useTeams } from "@/lib/league";
import { headlines, type Headline } from "@/lib/news";
import { useDraft, useTransactions } from "@/lib/sleeper";

/** The News tab's stories: a swipeable row of cards, or newspaper columns for reduced motion (see Stories). */
export function Headlines() {
  const { seasons, players, error } = useHistory();
  const { byRoster } = useTeams();
  const { data: txs } = useTransactions();
  const grades = useGrades(txs);
  const { data: draft } = useDraft(LEAGUE_ID);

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
    return headlines(season, seasons, players, (rid) => byRoster.get(rid)?.name ?? "Somebody", moves, draft ? { status: draft.draft.status, picks: draft.picks } : undefined);
  }, [seasons, players, byRoster, grades, txs, draft]);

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
  return <Stories news={news} />;
}

const REDUCE = "(prefers-reduced-motion: reduce)";
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(REDUCE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/** The deck for most visitors; the still newspaper columns for anyone who asks for less motion (and a lone story). */
function Stories({ news }: { news: Headline[] }) {
  const still = useSyncExternalStore(subscribe, () => window.matchMedia(REDUCE).matches, () => true);
  if (!still && news.length > 1) return <Deck news={news} />;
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

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const pad2 = (n: number) => String(n).padStart(2, "0");

/**
 * The stories as a row you swipe through, a few in view at once. Cards fully in view sit flat; as one slides off
 * either edge it swings away, shrinks and darkens by how much of it is out of view. Styles are written straight to
 * the cards each frame, so swiping never re-renders React. Motion idea from 21st.dev's Scroll Stacking Cards
 * (https://21st.dev/@kedhareswer/components/tilt-stack-scroll).
 */
function Deck({ news }: { news: Headline[] }) {
  const row = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const shades = useRef<(HTMLSpanElement | null)[]>([]);
  const count = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const prev = useRef<HTMLButtonElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const n = news.length;

  useEffect(() => {
    const s = row.current!;
    let frame = 0;
    const paint = () => {
      frame = 0;
      const left = s.scrollLeft, right = left + s.clientWidth;
      let first = -1;
      cards.current.forEach((el, i) => {
        if (!el) return;
        const a = el.offsetLeft, w = el.offsetWidth;
        const seen = clamp((Math.min(right, a + w) - Math.max(left, a)) / w, 0, 1); // share of the card in view
        if (first < 0 && seen > 0.9) first = i;
        const out = 1 - seen, side = a + w / 2 > (left + right) / 2 ? 1 : -1;
        el.style.transformOrigin = side > 0 ? "left center" : "right center";
        el.style.transform = `perspective(1200px) rotateY(${(-side * out * 28).toFixed(2)}deg) scale(${(1 - out * 0.08).toFixed(4)})`;
        shades.current[i]!.style.opacity = String((out * 0.55).toFixed(3));
      });
      const max = s.scrollWidth - s.clientWidth;
      count.current!.textContent = pad2(Math.max(first, 0) + 1);
      bar.current!.style.transform = `scaleX(${max > 0 ? (left / max).toFixed(4) : 1})`;
      prev.current!.disabled = left <= 1;
      next.current!.disabled = left >= max - 1;
    };
    const queue = () => (frame ||= requestAnimationFrame(paint));
    paint();
    s.addEventListener("scroll", queue, { passive: true });
    addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(frame);
      s.removeEventListener("scroll", queue);
      removeEventListener("resize", queue);
    };
  }, [n]);

  // One card's width (plus the gap) per press
  const go = (dir: number) => {
    const c = cards.current[0], s = row.current;
    if (c && s) s.scrollBy({ left: dir * (c.offsetWidth + parseFloat(getComputedStyle(s).columnGap)), behavior: "smooth" });
  };
  const arrow = "grid h-9 w-9 place-items-center rounded-full border border-rule text-ink transition hover:border-ink disabled:opacity-30 disabled:hover:border-rule";

  return (
    <div aria-roledescription="carousel" aria-label="Around the league">
      <div className="mb-3 flex items-center gap-3 smallcaps text-muted">
        <span aria-hidden>
          <span ref={count} className="font-display text-xl font-semibold italic text-ink">01</span> / {pad2(n)}
        </span>
        <span aria-hidden className="h-0.5 w-24 overflow-hidden rounded-full bg-rule">
          <span ref={bar} className="block h-full origin-left scale-x-0 bg-brick" />
        </span>
        <span className="ml-auto sm:hidden" aria-hidden>Swipe for more</span>
        <span className="ml-auto hidden gap-2 sm:flex">
          <button ref={prev} type="button" onClick={() => go(-1)} className={arrow} aria-label="Previous stories">←</button>
          <button ref={next} type="button" onClick={() => go(1)} className={arrow} aria-label="More stories">→</button>
        </span>
      </div>
      {/* Bleeds to the panel's edges so the next card peeks in from the side */}
      <div
        ref={row}
        className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-4 px-4 py-3 [scrollbar-width:none] sm:-mx-6 sm:scroll-px-6 sm:px-6 [&::-webkit-scrollbar]:hidden"
      >
        {news.map((h, i) => (
          <div
            key={h.key}
            ref={(el) => {
              cards.current[i] = el;
            }}
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${n}`}
            className="group relative flex w-[85%] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-rule bg-paper p-5 shadow-[0_24px_48px_-28px_rgb(0_0_0/0.8)] will-change-transform sm:w-[calc((100%-1rem)/2)] sm:p-6 lg:w-[calc((100%-2rem)/3)]"
          >
            <div className="flex items-start justify-between gap-3">
              <span aria-hidden className="font-display text-5xl font-semibold italic leading-[0.8] text-brick">
                {pad2(i + 1)}
              </span>
              <span className="smallcaps rounded-full border border-rule px-3 py-1.5 text-right text-muted">{h.tag}</span>
            </div>
            <h3 className="mt-6 font-display text-2xl font-semibold leading-[1.05] tracking-tight text-balance [overflow-wrap:anywhere]">
              {h.href ? (
                // The link stretches over the whole card
                <Link href={h.href} className="decoration-brick/50 decoration-2 underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                  {h.title}
                </Link>
              ) : (
                h.title
              )}
            </h3>
            <p className="mt-3 text-sm text-muted text-pretty">{h.body}</p>
            <span ref={(el) => { shades.current[i] = el; }} aria-hidden className="pointer-events-none absolute inset-0 bg-black opacity-0" />
          </div>
        ))}
      </div>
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
