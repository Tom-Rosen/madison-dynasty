"use client";
import { useState, type ReactNode } from "react";
import { useIdentity } from "@/components/identity";
import { Card, ErrorCard, Loading, ManagerTag, PageHeader, PosChip, SectionTitle, SortButton, useSort } from "@/components/ui";
import { fmtMargin, fmtPts, inSentence, useHistory, useTeams } from "@/lib/league";
import type { Players } from "@/lib/sleeper";
import { allPlay, finalPlaces, margin, powerRatings, regularSeason, weekReport, type Game, type SeasonInput } from "@/lib/stats";
import { DraftBoard } from "./draft-tab";
import { SeasonStandings } from "./standings-tab";

type Tab = "standings" | "weekly" | "draft";
const TABS: [Tab, string][] = [
  ["standings", "Standings"],
  ["weekly", "Week by week"],
  ["draft", "Draft"],
];

export default function SeasonsPage() {
  const { seasons, players, who, error, isLoading } = useHistory();
  const [year, setYear] = useState<string>();
  const [tab, setTab] = useState<Tab>("standings");
  const [week, setWeek] = useState<number>();
  if (error) return <ErrorCard error={error} />;
  if (isLoading || !seasons || !players) return <Loading />;

  const season = seasons.find((s) => s.season === year) ?? seasons[0];
  const champ = [...finalPlaces(season)].find(([, p]) => p === 1)?.[0];
  const pill = (on: boolean) => `min-h-11 rounded-full px-4 text-sm font-semibold transition ${on ? "bg-ink text-paper" : "text-muted hover:text-ink"}`;

  return (
    <>
      <PageHeader title={`The ${season.season} season`}>
        {champ
          ? `${inSentence(who(season.owner.get(champ) ?? "").name)} won it all. Everyone else has notes.`
          : season.lastWeek
            ? `Through week ${season.lastWeek}, and nobody’s holding the trophy yet.`
            : "Nothing’s been played yet. Enjoy the optimism while it lasts."}
      </PageHeader>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        {seasons.length > 1 && (
          <div className="flex gap-1 rounded-full border border-rule bg-card p-1" role="group" aria-label="Choose a season">
            {seasons.map((s) => (
              <button
                key={s.season}
                aria-pressed={s === season}
                onClick={() => {
                  setYear(s.season);
                  setWeek(undefined);
                }}
                className={`min-h-11 rounded-full px-4 font-display text-base font-semibold transition ${s === season ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}
              >
                {s.season}
              </button>
            ))}
          </div>
        )}
        <div className="flex gap-1 rounded-full border border-rule bg-card p-1" role="group" aria-label="Choose a view">
          {TABS.map(([k, label]) => (
            <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)} className={pill(tab === k)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "standings" && <SeasonStandings season={season} />}
      {tab === "draft" && <DraftBoard season={season} players={players} />}
      {tab === "weekly" &&
        (season.lastWeek ? (
          <>
            <div className="-mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0">
              <div className="flex w-max gap-1 rounded-full border border-rule bg-card p-1" role="group" aria-label="Choose a week">
                {Array.from({ length: season.lastWeek }, (_, i) => season.lastWeek - i).map((w) => (
                  <button
                    key={w}
                    aria-pressed={w === (week ?? season.lastWeek)}
                    onClick={() => setWeek(w)}
                    className={`min-h-11 min-w-11 rounded-full px-3 text-sm font-semibold transition ${w === (week ?? season.lastWeek) ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>
            <Report season={season} week={week ?? season.lastWeek} players={players} />
            <PowerRankings season={season} week={week ?? season.lastWeek} />
          </>
        ) : (
          <Card className="p-6 text-muted">No games scored yet. Come back after week 1, when the excuses start.</Card>
        ))}
    </>
  );
}

function Report({ season, week, players }: { season: SeasonInput; week: number; players: Players }) {
  const { who } = useHistory();
  const r = weekReport(season, week, players);
  if (!r) return null;
  const name = (rid: number) => who(season.owner.get(rid) ?? "").name;
  const tag = (rid: number) => who(season.owner.get(rid) ?? "");
  const best = r.managed[0];
  const worst = r.managed[r.managed.length - 1];
  const call = r.worstCall;
  const player = (id?: string) => (id ? players[id]?.n ?? "someone" : "an empty slot");

  return (
    <div className="mb-10 space-y-8">
      <SectionTitle aside={r.playoffs ? "playoffs" : "regular season"}>Week {week}</SectionTitle>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Award label="High score" value={fmtPts(r.high.pts)} who={<ManagerTag m={tag(r.high.rid)} size={20} />} />
        <Award label="Low score" value={fmtPts(r.low.pts)} who={<ManagerTag m={tag(r.low.rid)} size={20} />} />
        <Award label="Biggest blowout" value={`+${fmtMargin(margin(r.blowout))}`} who={<GameLine g={r.blowout} name={name} />} />
        <Award label="Closest game" value={`+${fmtMargin(margin(r.closest))}`} who={<GameLine g={r.closest} name={name} />} />
      </dl>

      {call && (
        <Card className="border-brick/40 p-5">
          <h2 className="font-display text-xl font-semibold italic">Worst call of the week</h2>
          <p className="mt-2 text-pretty">
            <strong>{inSentence(name(call.rid))}</strong> started {player(call.started?.id)} ({fmtPts(call.started?.pts ?? 0)}) over{" "}
            {player(call.benched.id)} ({fmtPts(call.benched.pts)}), who sat on the bench. That’s {fmtPts(call.gap)} points of pure regret.
          </p>
        </Card>
      )}

      <section>
        <SectionTitle aside="vs. the best lineup they could have set">Lineup grades</SectionTitle>
        <p className="mb-3 text-sm text-muted">
          Best managed: <strong className="text-ink">{inSentence(name(best.rid))}</strong> at {pct(best.pct)}. Worst: <strong className="text-ink">{inSentence(name(worst.rid))}</strong>, who left {fmtPts(worst.best - worst.actual)} on the bench.
        </p>
        <Card className="divide-y divide-rule">
          {r.managed.map((x) => (
            <div key={x.rid} className="flex items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <ManagerTag m={tag(x.rid)} size={22} className="text-sm" />
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-rule" aria-hidden>
                  <div className={`h-full rounded-full ${x === best ? "bg-field" : x === worst ? "bg-brick" : "bg-gold"}`} style={{ width: pct(x.pct) }} />
                </div>
              </div>
              <div className="w-24 shrink-0 text-right">
                <div className="font-display text-lg font-semibold tabular-nums">{pct(x.pct)}</div>
                <div className="text-xs text-muted tabular-nums">
                  {fmtPts(x.actual)} of {fmtPts(x.best)}
                </div>
              </div>
            </div>
          ))}
        </Card>
      </section>

      <section>
        <SectionTitle aside="best at each spot, any roster">Team of the week</SectionTitle>
        <Card className="divide-y divide-rule">
          {r.teamOfWeek.map((p) => (
            <div key={p.id} className="flex items-center gap-3 px-4 py-2.5">
              <PosChip pos={p.pos} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{players[p.id]?.n ?? "Unknown player"}</div>
                <div className="truncate text-xs text-muted">
                  {name(p.rid)}
                  {!p.started && <span className="ml-1.5 font-semibold text-brick">· on the bench</span>}
                </div>
              </div>
              <div className="font-display text-lg font-semibold tabular-nums">{fmtPts(p.pts)}</div>
            </div>
          ))}
        </Card>
      </section>
    </div>
  );
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

function Award({ label, value, who }: { label: string; value: string; who: ReactNode }) {
  return (
    <Card className="min-w-0 p-4">
      <dt className="smallcaps text-muted">{label}</dt>
      <dd className="mt-1 font-display text-2xl font-semibold tabular-nums sm:text-3xl">{value}</dd>
      <dd className="mt-1 text-sm">{who}</dd>
    </Card>
  );
}

function GameLine({ g, name }: { g: Game; name: (rid: number) => string }) {
  const [w, l] = g.a.pts >= g.b.pts ? [g.a, g.b] : [g.b, g.a];
  return (
    <span className="block text-pretty">
      <strong>{inSentence(name(w.rid))}</strong> <span className="text-muted">over</span> {inSentence(name(l.rid))}
    </span>
  );
}

function PowerRankings({ season, week }: { season: SeasonInput; week: number }) {
  const { who } = useHistory();
  const { me } = useIdentity();
  const { byRoster } = useTeams();
  const myOwner = me ? byRoster.get(me)?.roster.owner_id : undefined;
  const sorter = useSort<"rank" | "team" | "rating" | "field" | "luck">("rank", "asc");
  const through = Math.min(week, season.playoffStart - 1);
  const now = powerRatings(season, through);
  const before = through > 1 ? powerRatings(season, through - 1) : undefined;
  const fieldRec = allPlay(season, through);
  const actual = regularSeason({ ...season, lastWeek: through });
  const prevRank = new Map(before?.rows.map((r, i) => [r.rid, i + 1]));
  const rows = now.rows.map((r, i) => {
    const f = fieldRec.get(r.rid) ?? { w: 0, l: 0, t: 0 };
    const games = f.w + f.l + f.t;
    const fieldPct = games ? (f.w + f.t / 2) / games : 0;
    const luck = (actual.get(r.rid)?.w ?? 0) - fieldPct * through;
    const move = prevRank.has(r.rid) ? prevRank.get(r.rid)! - (i + 1) : 0;
    return { ...r, rank: i + 1, f, fieldPct, luck, move, name: who(season.owner.get(r.rid) ?? "").name.toLowerCase() };
  });
  const sorted = sorter.apply(rows, { rank: (r) => r.rank, team: (r) => r.name, rating: (r) => r.rating, field: (r) => r.fieldPct, luck: (r) => r.luck });

  return (
    <section>
      <SectionTitle aside={`through week ${through}`}>Power rankings</SectionTitle>
      <p className="mb-3 max-w-prose text-sm text-muted">
        Points per week, pulled toward the league average while the sample is small. After {now.weeks} {now.weeks === 1 ? "week" : "weeks"},{" "}
        {Math.round(now.shrink * 100)}% of the gap between teams counts as real; the rest is weekly noise. <strong className="text-ink">vs field</strong> is the record you’d have playing every team every week.{" "}
        <strong className="text-ink">Luck</strong> is actual wins minus the wins that record predicts.
      </p>
      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="smallcaps border-b border-rule text-left text-muted">
              <th scope="col" aria-sort={sorter.ariaSort("rank")} className="w-10 py-2 pl-4 font-normal"><SortButton s={sorter} col="rank" first="asc">#</SortButton></th>
              <th scope="col" aria-sort={sorter.ariaSort("team")} className="py-2 font-normal"><SortButton s={sorter} col="team" first="asc">Team</SortButton></th>
              <th scope="col" aria-sort={sorter.ariaSort("rating")} className="py-2 pr-2 text-right font-normal"><SortButton s={sorter} col="rating">Rating</SortButton></th>
              <th scope="col" aria-sort={sorter.ariaSort("field")} className="hidden py-2 pr-2 text-right font-normal sm:table-cell"><SortButton s={sorter} col="field">vs field</SortButton></th>
              <th scope="col" aria-sort={sorter.ariaSort("luck")} className="py-2 pr-4 text-right font-normal"><SortButton s={sorter} col="luck">Luck</SortButton></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {sorted.map(({ f, luck, move, ...r }) => {
              const mine = !!myOwner && season.owner.get(r.rid) === myOwner;
              return (
                <tr key={r.rid} className={mine ? "bg-gold-soft/60" : undefined}>
                  <td className="py-2.5 pl-4 align-top">
                    <div className="font-display text-lg font-semibold">{r.rank}</div>
                    {move !== 0 && (
                      <div className={`text-[11px] font-semibold ${move > 0 ? "text-field" : "text-brick"}`}>
                        <span aria-hidden>{move > 0 ? "▲" : "▼"}</span>
                        <span className="sr-only">{move > 0 ? "up" : "down"}</span>
                        {Math.abs(move)}
                      </div>
                    )}
                  </td>
                  <td className="max-w-0 py-2.5 align-top">
                    <ManagerTag m={who(season.owner.get(r.rid) ?? "")} size={22} />
                    <div className="mt-0.5 whitespace-nowrap pl-8 text-xs text-muted sm:hidden">
                      vs field {f.w}–{f.l}
                    </div>
                  </td>
                  <td className="py-2.5 pr-2 text-right align-top">
                    <div className="font-display text-lg font-semibold tabular-nums">{r.grade}</div>
                    <div className="text-xs text-muted tabular-nums">{fmtPts(r.rating)}</div>
                  </td>
                  <td className="hidden py-2.5 pr-2 text-right align-top tabular-nums sm:table-cell">
                    {f.w}–{f.l}
                    {f.t ? `–${f.t}` : ""}
                  </td>
                  <td className={`py-2.5 pr-4 text-right align-top font-semibold tabular-nums ${luck >= 0.5 ? "text-field" : luck <= -0.5 ? "text-brick" : "text-muted"}`}>
                    {luck > 0 ? "+" : luck < 0 ? "−" : ""}
                    {Math.abs(luck).toFixed(1)}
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
