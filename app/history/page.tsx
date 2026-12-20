"use client";
import { useState, type ReactNode } from "react";
import { BowlLogo, BowlRecap } from "@/components/badger-bowl";
import { badgerBowl, roman } from "@/lib/badger-bowl";
import { Card, ErrorCard, Loading, ManagerTag, PageHeader, PosChip, SectionTitle, TeamLogo } from "@/components/ui";
import { fmtMargin, fmtPts, inSentence, useHistory, type Manager } from "@/lib/league";
import { finalPlaces, margin, recordBook, type Game, type Side } from "@/lib/stats";

export default function HallOfFamePage() {
  const { seasons, players, who, error, isLoading } = useHistory();
  const [open, setOpen] = useState<string>();
  if (error) return <ErrorCard error={error} />;
  if (isLoading || !seasons || !players) return <Loading />;

  const book = recordBook(seasons, players);
  const n = seasons.length;
  // Numbered from the first season on Sleeper; seasons come newest first
  const bowls = seasons.map((s, i) => ({ s, number: n - i, bowl: badgerBowl(s, players) }));
  const shown = bowls.find((b) => b.s.season === open && b.bowl);
  return (
    <>
      <PageHeader title="Hall of Fame">
        {n} {n === 1 ? "season" : "seasons"} on Sleeper, {book.games} games, {Math.round(book.points).toLocaleString("en-US")} points. The record book only gets longer, and so do the grudges.
      </PageHeader>

      <section className="mb-10" aria-label="Champions">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {bowls.map(({ s, number, bowl }) => {
            const places = finalPlaces(s);
            const champ = [...places].find(([, p]) => p === 1)?.[0];
            const last = [...places].find(([, p]) => p === s.owner.size)?.[0];
            const owner = (rid?: number) => (rid ? who(s.owner.get(rid) ?? "") : undefined);
            const body = (
              <>
                <div className="absolute inset-x-0 top-0 h-1.5 bg-gold" aria-hidden />
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-display text-5xl font-black italic leading-none tracking-tight">{s.season}</h2>
                  {bowl && <BowlLogo n={number} season={s.season} size={64} className="-mr-1 -mt-1 shrink-0" />}
                </div>
                {champ ? (
                  <dl className="mt-4 space-y-3 text-sm">
                    <Plaque label="Champion" m={owner(champ)!} />
                    {last && <Plaque label="Last place" m={owner(last)!} />}
                  </dl>
                ) : (
                  <p className="mt-4 text-sm text-muted">Still being decided. Somebody’s name goes here soon.</p>
                )}
                {bowl && (
                  <p className="mt-4 border-t border-rule pt-2 text-sm font-semibold">
                    {open === s.season ? "Hide" : "Relive"} Badger Bowl {roman(number)}
                    <span aria-hidden className={`ml-1 inline-block transition-transform ${open === s.season ? "rotate-90" : ""}`}>›</span>
                  </p>
                )}
              </>
            );
            return bowl ? (
              <button
                key={s.season}
                type="button"
                aria-expanded={open === s.season}
                aria-controls="badger-bowl"
                onClick={() => {
                  setOpen(open === s.season ? undefined : s.season);
                  if (open !== s.season) requestAnimationFrame(() => document.getElementById("badger-bowl")?.scrollIntoView({ behavior: "smooth", block: "start" }));
                }}
                className={`relative overflow-hidden rounded-2xl border bg-card p-5 text-left shadow-[0_1px_0_rgba(23,21,15,0.04),0_8px_24px_-16px_rgba(23,21,15,0.25)] transition hover:-translate-y-0.5 hover:border-gold ${open === s.season ? "border-gold ring-2 ring-gold/40" : "border-rule"}`}
              >
                {body}
              </button>
            ) : (
              <Card key={s.season} className="relative overflow-hidden p-5">{body}</Card>
            );
          })}
        </div>
        {shown?.bowl && (
          <div className="mt-4">
            <BowlRecap key={shown.s.season} id="badger-bowl" bowl={shown.bowl} n={shown.number} who={(rid) => who(shown.s.owner.get(rid) ?? "")} players={players} />
          </div>
        )}
      </section>

      <div className="space-y-10">
        <section>
          <SectionTitle aside="one team, one week">Single games</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            <SideRecord label="Highest score" rows={book.highest} who={who} />
            <SideRecord label="Lowest score" rows={book.lowest} who={who} />
            <SideRecord label="Highest score in a loss" rows={book.highLoss} who={who} />
            <SideRecord label="Lowest score in a win" rows={book.lowWin} who={who} />
          </div>
        </section>

        <section>
          <SectionTitle aside="both sides of the scoreboard">Matchups</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            <GameRecord label="Biggest blowout" rows={book.blowout} who={who} />
            <GameRecord label="Closest game" rows={book.closest} who={who} />
          </div>
        </section>

        <section>
          <SectionTitle aside="streaks carry across seasons">Runs and seasons</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            <Record
              label="Longest winning streak"
              rows={book.winStreak.map((r) => ({ value: `${r.len}`, m: who(r.owner), note: span(r.from, r.to) }))}
            />
            <Record
              label="Longest losing streak"
              rows={book.loseStreak.map((r) => ({ value: `${r.len}`, m: who(r.owner), note: span(r.from, r.to) }))}
            />
            <Record
              label="Most points, regular season"
              rows={book.mostSeason.map((r) => ({ value: fmtPts(r.pf), m: who(r.owner), note: `${r.season} · went ${r.w}–${r.l}` }))}
            />
            <Record
              label="Fewest points, regular season"
              rows={book.fewestSeason.map((r) => ({ value: fmtPts(r.pf), m: who(r.owner), note: `${r.season} · went ${r.w}–${r.l}` }))}
            />
          </div>
        </section>

        <section>
          <SectionTitle aside="one player, one week">Player weeks</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {book.playerBests.map(({ pos, top }) => (
              <Record
                key={pos}
                label={<PosChip pos={pos} />}
                rows={top.map((p) => ({
                  value: fmtPts(p.pts),
                  m: { name: players[p.id]?.n ?? "Unknown player", avatar: null },
                  note: `${who(p.owner).name}${p.started ? "" : " (benched)"} · ${p.season} wk ${p.week}`,
                  plain: true,
                  team: players[p.id]?.t,
                }))}
              />
            ))}
          </div>
        </section>
      </div>
    </>
  );
}

const span = (a: Game, b: Game) => (a.season === b.season ? `${a.season} · wk ${a.week}–${b.week}` : `${a.season} wk ${a.week} → ${b.season} wk ${b.week}`);
const when = (g: Game) => `${g.season} · wk ${g.week}${g.tag === "winners" ? " · playoffs" : g.tag === "losers" ? " · Toilet Bowl" : ""}`;

function Plaque({ label, m }: { label: string; m: Manager }) {
  return (
    <div>
      <dt className="smallcaps text-muted">{label}</dt>
      <dd className="mt-1">
        {/* the card itself is a button, so no team link inside it */}
        <ManagerTag m={{ ...m, rosterId: undefined }} size={28} className="text-base" />
      </dd>
    </div>
  );
}

type Row = { value: string; m: Manager; note: string; plain?: boolean; team?: string | null }; // team: NFL logo for player rows

/** A record card: the holder big, the next two small. */
function Record({ label, rows }: { label: ReactNode; rows: Row[] }) {
  if (!rows.length) return null;
  const [first, ...rest] = rows;
  return (
    <Card className="min-w-0 p-4">
      <h3 className="smallcaps text-muted">{label}</h3>
      <div className="mt-1 flex items-baseline justify-between gap-3">
        <div className="font-display text-3xl font-semibold tabular-nums">{first.value}</div>
      </div>
      <div className="mt-1">
        {first.plain ? (
          <span className="flex items-center gap-2 font-semibold">
            <TeamLogo team={first.team} />
            {first.m.name}
          </span>
        ) : (
          <ManagerTag m={first.m} size={22} />
        )}
      </div>
      <div className="mt-0.5 text-xs text-muted">{first.note}</div>
      {rest.length > 0 && (
        <ol className="mt-3 space-y-1 border-t border-rule pt-2 text-xs">
          {rest.map((r, i) => (
            <li key={i} className="flex items-center gap-2">
              <span className="w-12 shrink-0 font-semibold tabular-nums">{r.value}</span>
              {r.plain && <TeamLogo team={r.team} size={16} />}
              <span className="min-w-0 truncate">
                {r.m.name} <span className="text-muted">· {r.note}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

function SideRecord({ label, rows, who }: { label: string; rows: { g: Game; me: Side; opp: Side }[]; who: (o: string) => Manager }) {
  return (
    <Record
      label={label}
      rows={rows.map(({ g, me, opp }) => ({
        value: fmtPts(me.pts),
        m: who(me.owner),
        note: `${when(g)} · ${me.pts > opp.pts ? "beat" : "lost to"} ${inSentence(who(opp.owner).name)}, ${fmtPts(opp.pts)}`,
      }))}
    />
  );
}

function GameRecord({ label, rows, who }: { label: string; rows: Game[]; who: (o: string) => Manager }) {
  return (
    <Record
      label={label}
      rows={rows.map((g) => {
        const [w, l] = g.a.pts >= g.b.pts ? [g.a, g.b] : [g.b, g.a];
        return { value: fmtMargin(margin(g)), m: who(w.owner), note: `over ${inSentence(who(l.owner).name)}, ${fmtPts(w.pts)}–${fmtPts(l.pts)} · ${when(g)}` };
      })}
    />
  );
}
