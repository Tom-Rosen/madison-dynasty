"use client";
import { useState, type ReactNode } from "react";
import { useIdentity } from "@/components/identity";
import { Card, ErrorCard, Loading, ManagerTag, PageHeader, PosChip, SectionTitle } from "@/components/ui";
import { fmtMargin, fmtPts, inSentence, useHistory, useTeams, type Manager } from "@/lib/league";
import { finalPlaces, margin, recordBook, seasonGames, series, type Game, type Side } from "@/lib/stats";

export default function HistoryPage() {
  const { seasons, players, who, error, isLoading } = useHistory();
  if (error) return <ErrorCard error={error} />;
  if (isLoading || !seasons || !players) return <Loading />;

  const book = recordBook(seasons, players);
  const n = seasons.length;
  return (
    <>
      <PageHeader title="History">
        {n} {n === 1 ? "season" : "seasons"} on Sleeper, {book.games} games, {Math.round(book.points).toLocaleString("en-US")} points. The record book only gets longer, and so do the grudges.
      </PageHeader>

      <section className="mb-10" aria-label="Champions">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {seasons.map((s) => {
            const places = finalPlaces(s);
            const champ = [...places].find(([, p]) => p === 1)?.[0];
            const last = [...places].find(([, p]) => p === s.owner.size)?.[0];
            const owner = (rid?: number) => (rid ? who(s.owner.get(rid) ?? "") : undefined);
            return (
              <Card key={s.season} className="relative overflow-hidden p-5">
                <div className="absolute inset-x-0 top-0 h-1.5 bg-gold" aria-hidden />
                <h2 className="font-display text-5xl font-black italic leading-none tracking-tight">{s.season}</h2>
                {champ ? (
                  <dl className="mt-4 space-y-3 text-sm">
                    <Plaque label="Champion" m={owner(champ)!} />
                    {last && <Plaque label="Last place" m={owner(last)!} />}
                  </dl>
                ) : (
                  <p className="mt-4 text-sm text-muted">Still being decided. Somebody’s name goes here soon.</p>
                )}
              </Card>
            );
          })}
        </div>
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
                }))}
              />
            ))}
          </div>
        </section>

        <HeadToHead />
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
        <ManagerTag m={m} size={28} className="text-base" />
      </dd>
    </div>
  );
}

type Row = { value: string; m: Manager; note: string; plain?: boolean };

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
      <div className="mt-1">{first.plain ? <span className="font-semibold">{first.m.name}</span> : <ManagerTag m={first.m} size={22} />}</div>
      <div className="mt-0.5 text-xs text-muted">{first.note}</div>
      {rest.length > 0 && (
        <ol className="mt-3 space-y-1 border-t border-rule pt-2 text-xs">
          {rest.map((r, i) => (
            <li key={i} className="flex items-baseline gap-2">
              <span className="w-12 shrink-0 font-semibold tabular-nums">{r.value}</span>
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

function HeadToHead() {
  const { seasons, who, managers } = useHistory();
  const { byRoster } = useTeams();
  const { me } = useIdentity();
  const myOwner = me ? byRoster.get(me)?.roster.owner_id ?? undefined : undefined;
  const current = [...(managers ?? [])].filter(([, m]) => m.rosterId).sort((a, b) => a[1].name.localeCompare(b[1].name));
  const [chosen, setChosen] = useState<string>();
  const owner = chosen ?? myOwner ?? current[0]?.[0];
  if (!seasons || !owner) return null;

  const all = series(seasons.flatMap(seasonGames));
  const mine = all
    .filter((p) => p.a === owner || p.b === owner)
    .map((p) => {
      const flip = p.b === owner;
      return { opp: flip ? p.a : p.b, w: flip ? p.bw : p.aw, l: flip ? p.aw : p.bw, t: p.t, avg: (flip ? -p.diff : p.diff) / p.games.length, last: p.games[p.games.length - 1] };
    })
    .sort((a, b) => b.w - b.l - (a.w - a.l) || b.avg - a.avg);
  const lopsided = [...all].sort((x, y) => Math.abs(y.aw - y.bw) - Math.abs(x.aw - x.bw) || y.games.length - x.games.length)[0];
  const [boss, victim] = lopsided && lopsided.aw >= lopsided.bw ? [lopsided.a, lopsided.b] : [lopsided?.b, lopsided?.a];

  return (
    <section>
      <SectionTitle aside="every meeting on Sleeper, playoffs included">Head to head</SectionTitle>
      {lopsided && boss && victim && (
        <p className="mb-4 max-w-prose text-sm text-muted">
          Most one-sided rivalry: <strong className="text-ink">{inSentence(who(boss).name)}</strong> is {Math.max(lopsided.aw, lopsided.bw)}–{Math.min(lopsided.aw, lopsided.bw)} against{" "}
          <strong className="text-ink">{inSentence(who(victim).name)}</strong>. Somebody owns somebody.
        </p>
      )}
      <label className="mb-3 flex max-w-sm flex-col gap-1 text-sm font-medium">
        Show the series for
        <select
          value={owner}
          onChange={(e) => setChosen(e.target.value)}
          className="min-h-11 rounded-xl border border-rule bg-card px-3 text-base"
        >
          {current.map(([id, m]) => (
            <option key={id} value={id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="smallcaps border-b border-rule text-left text-muted">
              <th scope="col" className="py-2 pl-4 font-normal">Opponent</th>
              <th scope="col" className="py-2 pr-2 text-right font-normal">W–L</th>
              <th scope="col" className="py-2 pr-4 text-right font-normal">
                <abbr title="Average margin per meeting" className="no-underline">Avg</abbr>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {mine.map((r) => {
              const lastWon = (r.last.a.owner === owner ? r.last.a.pts > r.last.b.pts : r.last.b.pts > r.last.a.pts);
              return (
                <tr key={r.opp}>
                  <td className="max-w-0 py-2.5 pl-4">
                    <ManagerTag m={who(r.opp)} size={22} />
                    <div className="mt-0.5 pl-8 text-xs text-muted">
                      Last: {lastWon ? "won" : "lost"} in {r.last.season} wk {r.last.week}
                    </div>
                  </td>
                  <td className="py-2.5 pr-2 text-right align-top font-display text-lg font-semibold tabular-nums">
                    {r.w}–{r.l}
                    {r.t ? `–${r.t}` : ""}
                  </td>
                  <td className={`py-2.5 pr-4 text-right align-top font-semibold tabular-nums ${r.avg >= 0 ? "text-field" : "text-brick"}`}>
                    {r.avg >= 0 ? "+" : "−"}
                    {fmtPts(Math.abs(r.avg))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </section>
  );
}
