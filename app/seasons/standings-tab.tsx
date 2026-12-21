"use client";
import { Card, ManagerTag, SortButton, useSort } from "@/components/ui";
import { fmtPts, ordinal, useHistory } from "@/lib/league";
import { finalPlaces, regularSeason, type SeasonInput } from "@/lib/stats";

/** One season's regular-season table plus where everyone finally finished. */
export function SeasonStandings({ season }: { season: SeasonInput }) {
  const { who, myOwner } = useHistory();
  const sorter = useSort<"rank" | "team" | "wl" | "pf" | "pa" | "finish">("rank", "asc");

  const places = finalPlaces(season);
  const teams = season.owner.size;
  const rows = [...regularSeason(season)].map(([rid, r]) => {
    const owner = season.owner.get(rid) ?? "";
    return { rid, owner, ...r, name: who(owner).name.toLowerCase(), place: places.get(rid) };
  });
  if (!rows.length) return <Card className="p-6 text-muted">No games played yet in {season.season}.</Card>;

  const sorted = sorter.apply(rows, {
    rank: (r) => r.rank,
    team: (r) => r.name,
    wl: (r) => r.w + r.t / 2 - r.l / 1000,
    pf: (r) => r.pf,
    pa: (r) => r.pa,
    finish: (r) => r.place ?? 99,
  });
  const regWeeks = Math.min(season.lastWeek, season.playoffStart - 1);
  const maxPf = Math.max(...rows.map((r) => r.pf), 1);

  return (
    <section>
      <p className="mb-3 text-sm text-muted">
        Regular season, weeks 1–{regWeeks}. <strong className="text-ink">Finish</strong> is where the playoffs and the Toilet Bowl left everyone.
      </p>
      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="smallcaps border-b border-rule text-muted">
              <th scope="col" aria-sort={sorter.ariaSort("rank")} className="w-10 py-2 pl-4 text-left font-normal">
                <SortButton s={sorter} col="rank" first="asc"><span aria-hidden>#</span><span className="sr-only">Rank</span></SortButton>
              </th>
              <th scope="col" aria-sort={sorter.ariaSort("team")} className="py-2 text-left font-normal">
                <SortButton s={sorter} col="team" first="asc">Team</SortButton>
              </th>
              <th scope="col" aria-sort={sorter.ariaSort("wl")} className="w-px whitespace-nowrap py-2 pr-2 text-right font-normal">
                <SortButton s={sorter} col="wl">W–L</SortButton>
              </th>
              <th scope="col" aria-sort={sorter.ariaSort("pf")} className="hidden w-px whitespace-nowrap py-2 pr-3 text-right font-normal sm:table-cell">
                <SortButton s={sorter} col="pf">PF</SortButton>
              </th>
              <th scope="col" aria-sort={sorter.ariaSort("pa")} className="hidden w-px whitespace-nowrap py-2 pr-3 text-right font-normal sm:table-cell">
                <SortButton s={sorter} col="pa">PA</SortButton>
              </th>
              <th scope="col" aria-sort={sorter.ariaSort("finish")} className="w-px whitespace-nowrap py-2 pl-2 pr-4 text-right font-normal">
                <SortButton s={sorter} col="finish" first="asc">Finish</SortButton>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {sorted.map((r) => (
              <tr key={r.rid} className={myOwner && r.owner === myOwner ? "bg-gold-soft/60" : undefined}>
                <td className="py-2.5 pl-4 font-display text-lg font-semibold text-muted">{r.rank}</td>
                <td className="max-w-0 py-2.5">
                  <ManagerTag m={who(r.owner)} size={24} />
                  {/* points for, as a share of the season's best */}
                  <span className="mt-1 ml-8 block h-1 overflow-hidden rounded-full bg-rule/60" aria-hidden>
                    <span className="block h-full rounded-full bg-field/70" style={{ width: `${(r.pf / maxPf) * 100}%` }} />
                  </span>
                  <div className="mt-0.5 truncate pl-8 text-xs text-muted tabular-nums sm:hidden">
                    {fmtPts(r.pf)} PF · {fmtPts(r.pa)} PA
                  </div>
                </td>
                <td className="whitespace-nowrap py-2.5 pr-2 text-right font-semibold tabular-nums">
                  {r.w}–{r.l}
                  {r.t ? `–${r.t}` : ""}
                </td>
                <td className="hidden py-2.5 pr-2 text-right tabular-nums sm:table-cell">{fmtPts(r.pf)}</td>
                <td className="hidden py-2.5 pr-2 text-right text-muted tabular-nums sm:table-cell">{fmtPts(r.pa)}</td>
                <td className="whitespace-nowrap py-2.5 pl-2 pr-4 text-right">
                  {r.place === 1 ? (
                    <span className="rounded-md bg-gold px-2 py-0.5 text-xs font-semibold text-paper">Champion</span>
                  ) : r.place === teams ? (
                    <span className="rounded-md bg-brick px-2 py-0.5 text-xs font-semibold text-paper">Last</span>
                  ) : r.place ? (
                    <span className="font-semibold">{ordinal(r.place)}</span>
                  ) : (
                    <span className="text-muted">TBD</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </section>
  );
}
