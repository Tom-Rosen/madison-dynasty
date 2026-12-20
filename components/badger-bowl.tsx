"use client";
import { useId } from "react";
import { bowlStory, roman, statLine, type Bowl, type BowlSide } from "@/lib/badger-bowl";
import { fmtPts, type Manager } from "@/lib/league";
import { useWeekStats, type Players, type WeekStat } from "@/lib/sleeper";
import { ManagerTag, PosChip, TeamLogo } from "./ui";

// Each edition gets its own ink, cycling through the palette
const INKS = ["var(--color-brick)", "var(--color-field)", "var(--color-lake)", "var(--color-gold-ink)", "var(--color-ink)"];
export const bowlInk = (n: number) => INKS[(n - 1) % INKS.length];

/** The seal for one Badger Bowl: engraved roundel with the name and year on the ring, the numeral under the Capitol dome. */
export function BowlLogo({ n, season, size = 120, className = "" }: { n: number; season: string; size?: number; className?: string }) {
  const id = useId();
  const ink = bowlInk(n);
  const numeral = roman(n);
  const numSize = numeral.length <= 2 ? 30 : numeral.length <= 3 ? 24 : 19;
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} role="img" aria-label={`Badger Bowl ${numeral} logo`}>
      <defs>
        {/* top text rides the outside of a small arc, bottom text the inside of a big one, so both read left to right */}
        <path id={`${id}-top`} d="M20,60 A40,40 0 0 1 100,60" />
        <path id={`${id}-bottom`} d="M13,60 A47,47 0 0 0 107,60" />
      </defs>
      <circle cx="60" cy="60" r="58" fill="var(--color-paper)" stroke={ink} strokeWidth="2.5" />
      <circle cx="60" cy="60" r="53" fill="none" stroke={ink} strokeWidth="0.8" />
      <circle cx="60" cy="60" r="35" fill="var(--color-card)" stroke={ink} strokeWidth="1.2" />
      <text fill={ink} fontSize="9.5" fontWeight="700" letterSpacing="2.6" className="font-sans">
        <textPath href={`#${id}-top`} startOffset="50%" textAnchor="middle">BADGER BOWL</textPath>
      </text>
      <text fill={ink} fontSize="9.5" fontWeight="700" letterSpacing="3" className="font-sans">
        <textPath href={`#${id}-bottom`} startOffset="50%" textAnchor="middle">{season}</textPath>
      </text>
      {/* stars between the words */}
      <path d="M13.5,60 l2.5,-2.5 2.5,2.5 -2.5,2.5Z M101.5,60 l2.5,-2.5 2.5,2.5 -2.5,2.5Z" fill={ink} />
      {/* Capitol dome over the numeral, lake waves under it */}
      <g fill="none" stroke={ink} strokeLinejoin="round" strokeLinecap="round">
        <path d="M52,46 V43 H68 V46 M54,43 V39 H66 V43 M55,39 C55,33 58,30 60,29 C62,30 65,33 65,39 M60,29 V25.5 M58.6,26.6 L61.4,26.2" strokeWidth="1.1" fill="none" />
        <path d="M44,86 q4,-2.5 8,0 t8,0 t8,0 t8,0 M47,90.5 q3.25,-2 6.5,0 t6.5,0 t6.5,0 t6.5,0" strokeWidth="1" />
      </g>
      <text x="60" y={66 + numSize * 0.38} textAnchor="middle" fill={ink} fontSize={numSize} fontWeight="900" fontStyle="italic" className="font-display">
        {numeral}
      </text>
    </svg>
  );
}

/** The full Badger Bowl: seal, scoreboard, story, MVP and the box score with both lineups side by side. */
export function BowlRecap({ bowl, n, who, players, id }: { bowl: Bowl; n: number; who: (rid: number) => Manager; players: Players; id: string }) {
  const name = (pid: string) => players[pid]?.n ?? "Unknown player";
  const { data: stats } = useWeekStats(bowl.season, bowl.week);
  const story = bowlStory(bowl, n, (rid) => who(rid).name, name);
  const { winner: w, loser: l } = bowl;
  return (
    <article id={id} className="animate-rise scroll-mt-6 rounded-2xl border border-rule bg-card p-4 shadow-[0_1px_0_rgba(23,21,15,0.04),0_8px_24px_-16px_rgba(23,21,15,0.25)] sm:p-6">
      <header className="flex items-center gap-4 sm:gap-6">
        <BowlLogo n={n} season={bowl.season} size={104} className="shrink-0 sm:h-32 sm:w-32" />
        <div className="min-w-0">
          <h2 className="font-display text-4xl font-black italic leading-none tracking-tight sm:text-5xl" style={{ color: bowlInk(n) }}>
            Badger Bowl {roman(n)}
          </h2>
          <p className="mt-2 text-sm text-muted">The {bowl.season} championship, week {bowl.week}</p>
        </div>
      </header>

      {/* Scoreboard */}
      <ol className="mt-6 divide-y divide-rule rounded-xl border border-rule">
        {[w, l].map((s, i) => (
          <li key={s.rid} className={`flex items-center gap-3 px-3 py-3 sm:px-4 ${i === 0 ? "bg-gold-soft/60" : ""}`}>
            <div className="min-w-0 flex-1">
              <ManagerTag m={who(s.rid)} size={32} className="text-base font-semibold" />
              <div className="mt-0.5 pl-10 text-xs text-muted">
                {ordinalSeed(s.seed)} seed · {s.rec.w}–{s.rec.l}
                {s.rec.t ? `–${s.rec.t}` : ""}
                {i === 0 && <span className="font-semibold text-gold-ink"> · Champion</span>}
              </div>
            </div>
            <span className={`font-display text-3xl tabular-nums sm:text-4xl ${i === 0 ? "font-black" : "font-semibold text-muted"}`}>{fmtPts(s.pts)}</span>
          </li>
        ))}
      </ol>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_16rem]">
        <div className="max-w-prose space-y-3 text-[15px] leading-relaxed">
          {story.map((p, i) => (
            <p key={i} className={i === 0 ? "font-display text-lg italic leading-snug" : ""}>{p}</p>
          ))}
        </div>
        <aside className="self-start rounded-xl border border-gold/60 bg-gold-soft p-4">
          <div className="smallcaps text-gold-ink">Game MVP</div>
          <div className="mt-2 flex items-center gap-2">
            <TeamLogo team={stats?.[bowl.mvp.id]?.team ?? players[bowl.mvp.id]?.t} size={28} />
            <span className="min-w-0 truncate font-display text-xl font-bold">{name(bowl.mvp.id)}</span>
          </div>
          <div className="mt-1 font-display text-4xl font-black tabular-nums">{fmtPts(bowl.mvp.pts)}</div>
          <div className="text-xs text-muted">points for {who(w.rid).name}</div>
          {stats && <div className="mt-2 border-t border-gold/40 pt-2 text-sm">{statLine(bowl.mvp.pos, stats[bowl.mvp.id]?.stats)}</div>}
        </aside>
      </div>

      {/* Box score: one lineup per team, stacked on phones and side by side (slot for slot) on wide screens */}
      <section className="mt-8" aria-label="Box score">
        <h3 className="mb-3 border-b border-ink/80 pb-1.5 font-display text-xl font-semibold italic">Box score</h3>
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
          {[w, l].map((side) => (
            <Lineup key={side.rid} side={side} m={who(side.rid)} mvp={bowl.mvp.id} name={name} players={players} stats={stats} />
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">NFL stats from Sleeper for week {bowl.week}, with the team each player suited up for that week.</p>
      </section>
    </article>
  );
}

/** One team's lineup for a game: slot, NFL logo, name, stat line and points, then what sat on the bench. */
/** live: the week is still being played, so a player with no stats yet hasn't kicked off rather than sat out. */
export function Lineup({ side, m, mvp, name, players, stats, live = false }: { side: Pick<BowlSide, "pts" | "starters" | "bench">; m: Manager; mvp?: string; live?: boolean; name: (id: string) => string; players: Players; stats?: Record<string, WeekStat> }) {
  const bench = side.bench.reduce((t, p) => t + p.pts, 0);
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-3 border-b border-rule pb-1.5">
        <span className="truncate font-semibold">{m.name}</span>
        <span className="font-display text-xl font-bold tabular-nums">{fmtPts(side.pts)}</span>
      </div>
      <ol className="divide-y divide-rule/70">
        {side.starters.map((p) => {
          const st = stats?.[p.id];
          return (
            <li key={p.id} className="flex items-center gap-2.5 py-2">
              <span className="smallcaps w-8 shrink-0 text-muted">{SLOT[p.slot ?? ""] ?? p.slot}</span>
              <TeamLogo team={st?.team ?? players[p.id]?.t} />
              <span className="min-w-0 flex-1">
                <span className={`block truncate ${p.id === mvp ? "font-bold" : "font-medium"}`}>
                  {name(p.id)}
                  {p.id === mvp && <span className="smallcaps ml-1.5 text-[10px] text-gold-ink">MVP</span>}
                </span>
                <span className="block text-xs leading-snug text-muted">
                  {stats ? (
                    <>
                      {live && !st?.stats?.gp ? "Yet to play" : statLine(p.pos, st?.stats)}
                      {st?.opp && <span className="whitespace-nowrap"> · vs {st.opp}</span>}
                    </>
                  ) : (
                    <span className="skeleton inline-block h-3 w-32 align-middle" />
                  )}
                </span>
              </span>
              <span className="w-11 shrink-0 text-right font-semibold tabular-nums">{fmtPts(p.pts)}</span>
            </li>
          );
        })}
      </ol>
      <div className="flex justify-between border-t border-rule pt-2 text-xs text-muted">
        <span>Left on the bench</span>
        <span className="tabular-nums">{fmtPts(bench)}</span>
      </div>
    </div>
  );
}

const SLOT: Record<string, string> = { SUPER_FLEX: "SF", FLEX: "FLX", REC_FLEX: "RFX", WRRB_FLEX: "W/R", DEF: "DEF" };
const ordinalSeed = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
