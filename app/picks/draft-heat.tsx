"use client";
import { useState } from "react";
import { Card, SectionTitle } from "@/components/ui";
import { fmtPts, fmtSigned } from "@/lib/league";

export type HeatPick = { pick_no: number; round: number; slot: number; pos: string; pts: number; poe: number; name: string; manager: string; mine: boolean; label: string };

const PREVIEW_ROUNDS = 8; // a startup draft runs 30+ rounds

// Five steps, like a contributions calendar: none for a pick that didn't beat its slot, then four of green
const LEVELS = ["bg-ink/[0.06] text-muted", "bg-field/25 text-ink", "bg-field/45 text-ink", "bg-field/70 text-paper", "bg-field text-paper"];

/** The draft as a board (rounds down, slots across), each pick shaded by career points over what its slot at its position usually yields. */
export function DraftHeat({ picks, rounds, perRound }: { picks: HeatPick[]; rounds: number; perRound: number }) {
  const best = picks.reduce((a, b) => (b.poe > a.poe ? b : a), picks[0]);
  const [open, setOpen] = useState(best?.pick_no);
  const [all, setAll] = useState(false);
  if (!picks.length) return null;

  // Quartiles of the picks that beat their slot, so the steps stay meaningful whatever the scale
  const gains = picks.filter((p) => p.poe > 0).map((p) => p.poe).sort((a, b) => a - b);
  const cut = (q: number) => gains[Math.floor(q * (gains.length - 1))] ?? 0;
  const level = (poe: number) => (poe <= 0 ? 0 : poe <= cut(0.25) ? 1 : poe <= cut(0.5) ? 2 : poe <= cut(0.75) ? 3 : 4);
  const at = new Map(picks.map((p) => [`${p.round}|${p.slot}`, p]));
  const shown = picks.find((p) => p.pick_no === open);

  return (
    <Card className="p-4 sm:p-5">
      <SectionTitle aside="career points over the slot">Draft board</SectionTitle>
      <p className="mb-4 max-w-prose text-sm text-muted">
        The stronger the green, the more a pick has outscored the player usually taken at that spot in his position. Gray picks haven’t beaten
        their slot. Tap a square for the details.
      </p>
      <div className="grid gap-1" style={{ gridTemplateColumns: `1.75rem repeat(${perRound}, minmax(0, 1fr))` }}>
        <span />
        {Array.from({ length: perRound }, (_, i) => (
          <span key={i} className="text-center text-[11px] tabular-nums text-muted" aria-hidden>{i + 1}</span>
        ))}
        {Array.from({ length: all ? rounds : Math.min(rounds, PREVIEW_ROUNDS) }, (_, r) => (
          <Row key={r} round={r + 1} perRound={perRound} at={at} level={level} open={open} setOpen={setOpen} />
        ))}
      </div>

      {rounds > PREVIEW_ROUNDS && (
        <button type="button" onClick={() => setAll(!all)} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
          {all ? `Show the first ${PREVIEW_ROUNDS} rounds` : `Show all ${rounds} rounds`}
        </button>
      )}

      <div className="mt-3 flex items-center justify-end gap-1 text-[11px] text-muted" aria-hidden>
        Under slot
        {LEVELS.map((c, i) => <span key={i} className={`size-3 rounded-[3px] ${c}`} />)}
        Best
      </div>

      {shown && (
        <p className="mt-3 border-t border-rule pt-3 text-sm" aria-live="polite">
          <span className="font-semibold tabular-nums text-muted">{shown.label}</span> <span className="font-semibold">{shown.name}</span>{" "}
          <span className="text-muted">({shown.pos}), taken by {shown.manager}.</span> {fmtPts(shown.pts)} points,{" "}
          <span className={`font-semibold ${shown.poe >= 0 ? "text-field" : "text-brick"}`}>{fmtSigned(shown.poe)}</span> against the slot.
        </p>
      )}
    </Card>
  );
}

function Row({ round, perRound, at, level, open, setOpen }: { round: number; perRound: number; at: Map<string, HeatPick>; level: (poe: number) => number; open?: number; setOpen: (n: number) => void }) {
  return (
    <>
      <span className="self-center text-[11px] font-semibold text-muted" aria-hidden>R{round}</span>
      {Array.from({ length: perRound }, (_, i) => {
        const p = at.get(`${round}|${i + 1}`);
        if (!p) return <span key={i} className="h-7 rounded-md border border-dashed border-rule" />;
        return (
          <button
            key={i}
            type="button"
            onClick={() => setOpen(p.pick_no)}
            aria-pressed={open === p.pick_no}
            aria-label={`${p.label} ${p.name}, ${p.pos}, ${p.manager}: ${fmtPts(p.pts)} points, ${fmtSigned(p.poe)} against the slot`}
            title={`${p.label} ${p.name}: ${fmtSigned(p.poe)}`}
            className={`h-7 rounded-md text-[11px] font-semibold transition hover:ring-2 hover:ring-ink/40 ${LEVELS[level(p.poe)]} ${open === p.pick_no ? "ring-2 ring-ink" : p.mine ? "ring-1 ring-gold" : ""}`}
          >
            {p.pos}
          </button>
        );
      })}
    </>
  );
}
