"use client";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { fmtMargin, fmtPts, fmtSigned, inSentence, type Manager } from "@/lib/league";
import { series, seriesFrom, type Game } from "@/lib/stats";
import { Avatar, ManagerTag, Segmented, SortButton, useSort } from "./ui";

type Detail = ReturnType<typeof seriesFrom>;
type Open = { row: string; col: string; rect: DOMRect; pinned: boolean };
const CARD_W = 300;
// Mixing the deep field green toward cream turns it grey; a brighter green keeps light shades reading as green.
const LEAD = "#2e7d50";

/** Every manager against every other: the row manager's record in each cell, shaded green when they lead and brick when they trail. */
export function RivalryGrid({ games, who, me }: { games: Game[]; who: (owner: string) => Manager; me?: string }) {
  const [mode, setMode] = useState<"record" | "margin">("record");
  const [open, setOpen] = useState<Open>();
  // "overall", "name", or "vs:<owner>" to rank rows by their record against one opponent
  const sorter = useSort<string>("overall", "desc");

  const { owners, cells, overall, maxDiff, maxAvg } = useMemo(() => {
    const cells = new Map<string, Detail>();
    const overall = new Map<string, { w: number; l: number; t: number }>();
    for (const p of series(games))
      for (const [x, y] of [[p.a, p.b], [p.b, p.a]]) {
        const d = seriesFrom(p, x);
        cells.set(`${x}|${y}`, d);
        const o = overall.get(x) ?? { w: 0, l: 0, t: 0 };
        overall.set(x, { w: o.w + d.w, l: o.l + d.l, t: o.t + d.t });
      }
    const pct = (o: string) => {
      const r = overall.get(o)!;
      return (r.w + r.t / 2) / Math.max(1, r.w + r.l + r.t);
    };
    const owners = [...overall.keys()].sort((a, b) => pct(b) - pct(a));
    const all = [...cells.values()];
    return {
      owners,
      cells,
      overall,
      maxDiff: Math.max(1, ...all.map((d) => Math.abs(d.w - d.l))),
      maxAvg: Math.max(1, ...all.map((d) => Math.abs(d.avg))),
    };
  }, [games]);

  const pctOf = (o: string) => {
    const r = overall.get(o)!;
    return (r.w + r.t / 2) / Math.max(1, r.w + r.l + r.t);
  };
  const vs = (row: string, col: string) => {
    const d = cells.get(`${row}|${col}`);
    return d ? d.w - d.l + d.avg / 1000 : row === col ? -Infinity : -1e6; // never played sorts to the bottom
  };
  const rows = sorter.apply(owners, {
    overall: pctOf,
    name: (o) => who(o).name.toLowerCase(),
    ...Object.fromEntries(owners.map((col) => [`vs:${col}`, (row: string) => vs(row, col)])),
  });

  // Close the scorecard on scroll, resize, Escape, or a tap outside any cell.
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(undefined);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const onDown = (e: PointerEvent) => !(e.target as Element).closest("[data-rivalry-cell]") && close();
    addEventListener("scroll", close, true);
    addEventListener("resize", close);
    addEventListener("keydown", onKey);
    addEventListener("pointerdown", onDown);
    return () => {
      removeEventListener("scroll", close, true);
      removeEventListener("resize", close);
      removeEventListener("keydown", onKey);
      removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const shade = (d: Detail): CSSProperties => {
    const v = mode === "record" ? (d.w - d.l) / maxDiff : d.avg / maxAvg;
    if (!v) return {};
    return { background: `color-mix(in srgb, ${v > 0 ? LEAD : "var(--color-brick)"} ${Math.round(8 + Math.abs(v) * 30)}%, var(--color-card))` };
  };
  const label = (d: Detail) => (mode === "record" ? `${d.w}–${d.l}${d.t ? `–${d.t}` : ""}` : fmtSigned(d.avg, fmtMargin));
  const show = (row: string, col: string, el: Element, pinned: boolean) => setOpen({ row, col, rect: el.getBoundingClientRect(), pinned });
  const isOpen = (row: string, col: string) => open?.row === row && open?.col === col;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Shade cells by" value={mode} onChange={setMode} options={[["record", "Record"], ["margin", "Points a game"]] as const} />
        <div className="flex items-center gap-2 text-xs text-muted" aria-hidden>
          Trails
          <span className="h-2.5 w-24 rounded-full bg-[linear-gradient(90deg,color-mix(in_srgb,var(--color-brick)_38%,var(--color-card)),var(--color-card),color-mix(in_srgb,#2e7d50_38%,var(--color-card)))] ring-1 ring-rule" />
          Leads
        </div>
      </div>

      <div className="relative">
        <div className="relative overflow-x-auto rounded-2xl border border-rule bg-card">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <caption className="sr-only">Head-to-head records. Each cell is the row manager’s record against the column manager. Hover, tap or focus a cell for the full series.</caption>
            <thead>
              <tr>
                <th scope="col" aria-sort={sorter.ariaSort("name")} className="smallcaps sticky left-0 z-10 border-b border-r border-rule frost px-3 py-2 text-left align-bottom font-normal text-muted">
                  <SortButton s={sorter} col="name" first="asc">Manager</SortButton>
                </th>
                {owners.map((o) => (
                  <th key={o} scope="col" aria-sort={sorter.ariaSort(`vs:${o}`)} className="min-w-16 border-b border-rule px-1 py-2 align-bottom font-normal">
                    <SortButton s={sorter} col={`vs:${o}`} stacked>
                      <Avatar src={who(o).avatar} name={who(o).name} size={22} />
                      <span className="line-clamp-2 text-center text-[11px] leading-tight [overflow-wrap:anywhere]">{who(o).name}</span>
                      <span className="sr-only">: rank by record against</span>
                    </SortButton>
                  </th>
                ))}
                <th scope="col" aria-sort={sorter.ariaSort("overall")} className="smallcaps border-b border-l border-rule px-3 py-2 text-right align-bottom font-normal text-muted">
                  <SortButton s={sorter} col="overall">Overall</SortButton>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const mine = row === me;
                const o = overall.get(row)!;
                return (
                  <tr key={row}>
                    <th
                      scope="row"
                      className={`sticky left-0 z-10 w-36 min-w-36 max-w-36 border-r border-rule px-3 py-1 text-left text-xs font-normal ${mine ? "bg-[#2e2815]" : "frost"}`}
                    >
                      <ManagerTag m={who(row)} size={22} />
                    </th>
                    {owners.map((col) => {
                      if (row === col)
                        return <td key={col} aria-label="Same manager" className="bg-[repeating-linear-gradient(135deg,var(--color-rule)_0_1px,transparent_1px_7px)]" />;
                      const d = cells.get(`${row}|${col}`);
                      if (!d)
                        return (
                          <td key={col} className="text-center text-muted">
                            <span aria-label="Never played">–</span>
                          </td>
                        );
                      return (
                        <td key={col} className={`p-0.5 ${mine ? "bg-gold-soft/50" : ""}`}>
                          <button
                            data-rivalry-cell
                            style={shade(d)}
                            aria-expanded={isOpen(row, col)}
                            aria-label={`${who(row).name} against ${who(col).name}: ${d.w} wins, ${d.l} losses${d.t ? `, ${d.t} ties` : ""}`}
                            onPointerEnter={(e) => e.pointerType === "mouse" && !open?.pinned && show(row, col, e.currentTarget, false)}
                            onPointerLeave={(e) => e.pointerType === "mouse" && !open?.pinned && setOpen(undefined)}
                            onFocus={(e) => !open?.pinned && show(row, col, e.currentTarget, false)}
                            onClick={(e) => (isOpen(row, col) && open?.pinned ? setOpen(undefined) : show(row, col, e.currentTarget, true))}
                            className={`h-11 w-full rounded-md px-1 text-[13px] font-semibold tabular-nums transition hover:ring-2 hover:ring-ink/60 ${isOpen(row, col) ? "ring-2 ring-ink" : ""}`}
                          >
                            {label(d)}
                          </button>
                        </td>
                      );
                    })}
                    <td className={`border-l border-rule px-3 py-1 text-right tabular-nums ${mine ? "bg-gold-soft" : ""}`}>
                      <div className="font-semibold">
                        {o.w}–{o.l}
                        {o.t ? `–${o.t}` : ""}
                      </div>
                      <div className="text-[11px] text-muted">{(((o.w + o.t / 2) / Math.max(1, o.w + o.l + o.t)) * 100).toFixed(1)}%</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {/* on a phone most columns sit off to the right: a fade at the edge says there is more */}
        <div aria-hidden className="pointer-events-none absolute inset-y-px right-px w-8 rounded-r-2xl bg-linear-to-l from-paper to-transparent sm:hidden" />
      </div>
      <p className="mt-2 text-xs text-muted sm:hidden">Swipe the grid sideways to see every manager.</p>

      {open && <Scorecard open={open} d={cells.get(`${open.row}|${open.col}`)!} who={who} />}
    </div>
  );
}

/** The full story of one series, floated next to the cell that opened it. */
function Scorecard({ open, d, who }: { open: Open; d: Detail; who: (owner: string) => Manager }) {
  const { rect } = open;
  const a = who(open.row);
  const b = who(open.col);
  const left = Math.min(Math.max(8, rect.left + rect.width / 2 - CARD_W / 2), innerWidth - CARD_W - 8);
  const below = rect.bottom + 380 < innerHeight;
  const pos: CSSProperties = below ? { left, top: rect.bottom + 8 } : { left, bottom: innerHeight - rect.top + 8 };
  const first = d.games[0].g;
  const last = d.games[d.games.length - 1].g;
  const years = first.season === last.season ? first.season : `${first.season}–${last.season}`;
  const lead = d.w === d.l ? `Dead even at ${d.w}–${d.l}` : d.w > d.l ? `${inSentence(a.name)} leads ${d.w}–${d.l}` : `${inSentence(b.name)} leads ${d.l}–${d.w}`;
  const recent = [...d.games].reverse();
  const shown = recent.slice(0, 6);

  return (
    <div
      role="status"
      style={{ ...pos, width: CARD_W }}
      className={`fixed z-40 rounded-2xl frost border border-rule p-4 text-sm shadow-[0_18px_40px_-18px_rgba(23,21,15,0.55)] ${open.pinned ? "" : "pointer-events-none"}`}
    >
      <div className="flex items-center gap-2 font-display text-lg font-semibold italic leading-tight">
        <Avatar src={a.avatar} name={a.name} size={22} />
        <span className="min-w-0 truncate">{a.name}</span>
      </div>
      <div className="my-0.5 pl-8 text-xs text-muted">versus</div>
      <div className="flex items-center gap-2 font-display text-lg font-semibold italic leading-tight">
        <Avatar src={b.avatar} name={b.name} size={22} />
        <span className="min-w-0 truncate">{b.name}</span>
      </div>

      <p className="mt-3 font-semibold">
        {lead} <span className="font-normal text-muted">· {years}</span>
      </p>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-y border-rule py-3 text-xs">
        <div>
          <dt className="smallcaps text-muted">A game</dt>
          <dd className={`font-display text-base font-semibold ${d.avg >= 0 ? "text-field" : "text-brick"}`}>
            {fmtSigned(d.avg, fmtMargin)}
          </dd>
        </div>
        <div>
          <dt className="smallcaps text-muted">Points</dt>
          <dd className="font-display text-base font-semibold tabular-nums">
            {fmtPts(d.pf)}–{fmtPts(d.pa)}
          </dd>
        </div>
        {d.bigWin && (
          <div>
            <dt className="smallcaps text-muted">Biggest win</dt>
            <dd>
              <span className="font-semibold">+{fmtMargin(d.bigWin.diff)}</span> <span className="text-muted">{d.bigWin.g.season} wk {d.bigWin.g.week}</span>
            </dd>
          </div>
        )}
        {d.bigLoss && (
          <div>
            <dt className="smallcaps text-muted">Worst loss</dt>
            <dd>
              <span className="font-semibold">−{fmtMargin(-d.bigLoss.diff)}</span> <span className="text-muted">{d.bigLoss.g.season} wk {d.bigLoss.g.week}</span>
            </dd>
          </div>
        )}
        {d.run && d.run.len > 1 && (
          <div className="col-span-2">
            <dt className="smallcaps text-muted">Longest run</dt>
            <dd>
              {inSentence((d.run.won ? a : b).name)} won {d.run.len} straight
            </dd>
          </div>
        )}
      </dl>

      <ol className="mt-3 space-y-1 text-xs">
        {shown.map(({ g, me, opp, diff }) => (
          <li key={`${g.season}-${g.week}`} className="flex items-center gap-2">
            <span
              className={`grid h-5 w-5 shrink-0 place-items-center rounded text-[11px] font-semibold ${diff > 0 ? "bg-field text-paper" : diff < 0 ? "bg-brick text-paper" : "bg-rule text-ink"}`}
            >
              {diff > 0 ? "W" : diff < 0 ? "L" : "T"}
            </span>
            <span className="w-20 shrink-0 text-muted">
              {g.season} wk {g.week}
            </span>
            <span className="font-semibold tabular-nums">
              {fmtPts(me)}–{fmtPts(opp)}
            </span>
            {g.tag && <span className="ml-auto text-[11px] font-semibold text-gold-ink">{g.tag === "winners" ? "Playoffs" : "Toilet Bowl"}</span>}
          </li>
        ))}
        {recent.length > shown.length && <li className="pl-7 text-muted">+{recent.length - shown.length} older</li>}
      </ol>
      {open.pinned && <p className="mt-3 text-[11px] text-muted">Tap anywhere else to close.</p>}
    </div>
  );
}
