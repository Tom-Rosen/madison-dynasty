"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Manager } from "@/lib/league";
import { teamLogoUrl, type Players } from "@/lib/sleeper";
import { GlassPill, TabLabel } from "./glass-pill";

export function Avatar({ src, name, size = 36, className = "" }: { src: string | null; name: string; size?: number; className?: string }) {
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size };
  if (!src || broken) {
    return (
      <span
        style={{ ...style, fontSize: size * 0.4 }}
        className={`inline-grid shrink-0 place-items-center rounded-full bg-field font-display font-semibold text-paper ${className}`}
        aria-hidden
      >
        {name.replace(/[^\p{L}\p{N}]/gu, "").charAt(0).toUpperCase() || "?"}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static export, Sleeper CDN thumbnails are already small
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      style={style}
      onError={() => setBroken(true)}
      className={`shrink-0 rounded-full object-cover ring-1 ring-ink/10 ${className}`}
    />
  );
}

const POS_STYLE: Record<string, string> = {
  QB: "bg-brick text-paper",
  RB: "bg-field text-paper",
  WR: "bg-[#2b4c7e] text-white",
  TE: "bg-gold text-paper",
  K: "bg-muted text-paper",
  DEF: "bg-[#6a3e5c] text-white",
};

export function PosChip({ pos, className = "" }: { pos: string; className?: string }) {
  return (
    <span
      className={`inline-grid h-6 w-9 shrink-0 place-items-center rounded-[5px] text-[11px] font-bold tracking-wide ${POS_STYLE[pos] ?? "bg-rule text-ink"} ${className}`}
    >
      {pos}
    </span>
  );
}

/** An NFL team's logo; a blank disc for free agents or when the image fails, so rows stay aligned. */
export function TeamLogo({ team, size = 22 }: { team?: string | null; size?: number }) {
  const [broken, setBroken] = useState(false);
  if (!team || broken) return <span aria-hidden className="shrink-0 rounded-full bg-rule/70" style={{ width: size, height: size }} />;
  return <img src={teamLogoUrl(team)} alt="" title={team} width={size} height={size} loading="lazy" onError={() => setBroken(true)} className="shrink-0 object-contain" />;
}

// Plain-English names for lineup slot abbreviations (shown as a tooltip and read by screen readers)
const SLOT_FULL: Record<string, string> = {
  SF: "Superflex: QB, RB, WR or TE",
  FLX: "Flex: RB, WR or TE",
  RFX: "Receiver flex: WR or TE",
  "W/R": "WR or RB flex",
  DEF: "Team defense",
  K: "Kicker",
};

export function PlayerRow({ id, players, slot }: { id: string; players?: Players; slot?: string }) {
  const p = players?.[id];
  return (
    <li className="flex items-center gap-3 py-2.5">
      {slot && (
        <abbr title={SLOT_FULL[slot] ?? slot} className="smallcaps w-8 shrink-0 text-muted no-underline">
          {slot}
        </abbr>
      )}
      <PosChip pos={p?.p ?? "?"} />
      <TeamLogo team={p?.t} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{p?.n ?? (players ? "Unknown player" : "…")}</div>
      </div>
      <div className="shrink-0 text-right text-xs text-muted">
        {p?.t ?? "FA"}
        {p?.a ? <span className="ml-2 text-ink/70">{p.a}y</span> : null}
      </div>
    </li>
  );
}

/** A manager's avatar and team name, linked to their team page while they're still in the league. */
export function ManagerTag({ m, size = 24, className = "" }: { m: Manager; size?: number; className?: string }) {
  const body = (
    <>
      <Avatar src={m.avatar} name={m.name} size={size} />
      <span className="line-clamp-2 min-w-0 [overflow-wrap:anywhere]">{m.name}</span>
    </>
  );
  const cls = `inline-flex min-w-0 max-w-full items-center gap-2 font-semibold ${className}`;
  return m.rosterId ? (
    <Link href={`/team/${m.rosterId}`} className={`${cls} hover:underline`}>{body}</Link>
  ) : (
    <span className={cls}>{body}</span>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-rule bg-card shadow-[0_1px_0_rgba(23,21,15,0.04),0_8px_24px_-16px_rgba(23,21,15,0.25)] ${className}`}>
      {children}
    </section>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3 border-b border-ink/80 pb-1.5">
      <h2 className="shrink-0 font-display text-xl font-semibold italic tracking-tight">{children}</h2>
      {aside && <div className="text-right text-xs text-muted">{aside}</div>}
    </div>
  );
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="mb-6 animate-rise">
      <h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">{title}</h1>
      {children && <div className="mt-2 max-w-prose text-muted">{children}</div>}
    </header>
  );
}

export function Loading({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-10 w-2/3" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton h-14" style={{ opacity: 1 - i * 0.1 }} />
      ))}
    </div>
  );
}

export function ErrorCard({ error }: { error: unknown }) {
  return (
    <Card className="p-6 text-center">
      <div className="font-display text-2xl italic">Sleeper isn’t picking up</div>
      <p className="mx-auto mt-2 max-w-sm text-sm text-muted">
        We couldn’t load the league from Sleeper. It’s usually back within a minute, unlike your waiver claims.
      </p>
      <button onClick={() => location.reload()} className="mt-4 min-h-11 rounded-full bg-ink px-6 text-sm font-semibold text-paper">
        Try again
      </button>
      {error instanceof Error && (
        <details className="mt-4 text-xs text-muted">
          <summary className="cursor-pointer">Technical details</summary>
          <p className="mt-1 font-mono">{error.message}</p>
        </details>
      )}
    </Card>
  );
}

export type SortDir = "asc" | "desc";
type SortValue = number | string;

/** Click-to-sort state for a table. The first click on a column uses its natural direction; the next click flips it. */
export function useSort<K extends string>(defaultKey: K, defaultDir: SortDir = "asc") {
  const [sort, setSort] = useState<{ key: K; dir: SortDir }>({ key: defaultKey, dir: defaultDir });
  const toggle = (key: K, first: SortDir) => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: first }));
  /** Stable sort by the active column; ties keep their default order. */
  const apply = <T,>(rows: T[], values: Record<K, (row: T) => SortValue>) => {
    const value = values[sort.key];
    const sign = sort.dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const x = value(a);
      const y = value(b);
      return sign * (typeof x === "string" ? x.localeCompare(String(y), undefined, { sensitivity: "base", ignorePunctuation: true }) : x - Number(y));
    });
  };
  const ariaSort = (key: K) => (sort.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined);
  return { sort, toggle, apply, ariaSort, isDefault: sort.key === defaultKey && sort.dir === defaultDir };
}

/** A column header that sorts its table. Put it inside the <th>, which carries aria-sort. */
export function SortButton<K extends string>({
  col,
  first = "desc",
  s,
  children,
  stacked = false,
  className = "",
}: {
  col: K;
  stacked?: boolean; // tall header content (avatar over name): full-width column, no negative margin
  first?: SortDir;
  s: { sort: { key: K; dir: SortDir }; toggle: (key: K, first: SortDir) => void; isDefault: boolean };
  children: ReactNode;
  className?: string;
}) {
  const active = s.sort.key === col;
  return (
    <button
      type="button"
      onClick={() => s.toggle(col, first)}
      // The after: layer is the tap target: at least 44px wide, centered, without widening narrow columns like "#"
      className={`${stacked ? "flex w-full flex-col justify-end" : "-my-3 inline-flex uppercase tracking-[inherit]"} relative min-h-11 items-center gap-1 transition after:absolute after:inset-y-0 after:left-1/2 after:w-full after:min-w-11 after:-translate-x-1/2 hover:text-ink ${active ? "text-ink" : ""} ${className}`}
    >
      {children}
      {/* Phones are tight: only show the arrow once someone has picked a sort. */}
      <span aria-hidden className={`text-[9px] ${active ? "" : "opacity-35"} ${active && !s.isDefault ? "" : "hidden sm:inline"}`}>
        {active ? (s.sort.dir === "asc" ? "▲" : "▼") : "↕"}
      </span>
      {active && <span className="sr-only">, sorted {s.sort.dir === "asc" ? "ascending" : "descending"}</span>}
    </button>
  );
}

/**
 * A row of pill buttons where exactly one is on (tabs, seasons, weeks, modes). Uses aria-pressed rather than
 * tab roles because each choice just filters the same page.
 */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  display = false,
  dividerAt,
  scroll = false,
  className = "",
}: {
  label: string;
  options: readonly (readonly [T, ReactNode])[];
  value: T;
  onChange: (v: T) => void;
  display?: boolean; // years set in the display face
  dividerAt?: number; // index that starts a second group, e.g. future seasons after past ones
  scroll?: boolean; // one row that scrolls sideways (wrap it in an overflow-x-auto parent) instead of wrapping
  className?: string;
}) {
  return (
    <div className={`glass-host ${scroll ? "flex w-max" : "inline-flex flex-wrap"} gap-1 rounded-full border border-rule bg-card p-1 ${className}`} role="group" aria-label={label}>
      <GlassPill />
      {options.map(([v, text], i) => (
        <button
          key={String(v)}
          type="button"
          aria-pressed={v === value}
          onClick={() => onChange(v)}
          className={`min-h-11 min-w-11 rounded-full px-4 transition ${display ? "font-display text-base" : "text-sm"} ${
            v === value ? "bg-ink/10 font-bold text-ink" : "font-medium text-muted hover:text-ink"
          } ${i === dividerAt ? "ml-1 border-l border-rule" : ""}`}
        >
          <TabLabel>{text}</TabLabel>
        </button>
      ))}
    </div>
  );
}

/**
 * A live number that washes gold for a moment when it changes, so a refresh shows what moved. Nothing on first
 * render: only a real change replays it (the key remounts the span).
 */
export function Flash({ value, children, className = "" }: { value: number | undefined; children: ReactNode; className?: string }) {
  const last = useRef(value);
  const [changes, setChanges] = useState(0);
  useEffect(() => {
    if (last.current != null && value != null && last.current !== value) setChanges((n) => n + 1);
    last.current = value;
  }, [value]);
  return (
    <span key={changes} className={`${changes ? "animate-flash rounded-sm" : ""} ${className}`}>
      {children}
    </span>
  );
}
