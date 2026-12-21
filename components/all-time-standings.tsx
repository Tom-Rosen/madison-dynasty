"use client";
import { ordinal, useHistory } from "@/lib/league";
import { managerCareer } from "@/lib/stats";
import { Card, ManagerTag, SectionTitle, SortButton, useSort } from "./ui";

type Career = ReturnType<typeof managerCareer>;

/** Every manager's career on Sleeper: finishes by season, record, and podium counts. */
export function AllTimeStandings() {
  const { seasons, managers, who, myOwner, error, isLoading } = useHistory();
  const sorter = useSort<"rank" | "name" | "form" | "yrs" | "wl" | "pct" | "first" | "second" | "third">("rank", "asc");
  if (error) return null; // the Overview page shows the error card
  if (isLoading || !seasons || !managers) return <div className="skeleton mt-10 h-72" aria-busy="true" aria-label="Loading all-time standings" />;

  const owners = new Set(seasons.flatMap((s) => [...s.owner.values()]));
  const rows = [...owners]
    .map((owner) => {
      const c = managerCareer(seasons, owner);
      const count = (p: number) => c.years.filter((y) => y.place === p).length;
      const games = c.reg.w + c.reg.l + c.reg.t;
      return { owner, c, firsts: count(1), seconds: count(2), thirds: count(3), pct: games ? (c.reg.w + c.reg.t / 2) / games : 0 };
    })
    .filter((r) => r.c.years.length)
    // Medal-table order: titles, then runner-ups, then thirds, then regular-season win %.
    .sort((a, b) => b.firsts - a.firsts || b.seconds - a.seconds || b.thirds - a.thirds || b.pct - a.pct)
    .map((r, i) => ({ ...r, rank: i + 1 }));
  const latest = (c: Career) => {
    const y = c.years[c.years.length - 1];
    return y?.place ?? y?.reg?.rank ?? 99;
  };
  const sorted = sorter.apply(rows, {
    rank: (r) => r.rank,
    name: (r) => who(r.owner).name.toLowerCase(),
    form: (r) => latest(r.c),
    yrs: (r) => r.c.years.length,
    wl: (r) => r.c.reg.w,
    pct: (r) => r.pct,
    first: (r) => r.firsts,
    second: (r) => r.seconds,
    third: (r) => r.thirds,
  });

  const years = seasons.map((s) => s.season).sort();
  const span = years.length > 1 ? `${years[0]} → ${years[years.length - 1]}` : years[0];
  const medal = (n: number, cls: string) => (n ? <span className={`font-display text-lg font-semibold ${cls}`}>{n}</span> : <span className="text-muted">–</span>);

  return (
    <section>
      <SectionTitle aside={span}>All-time standings</SectionTitle>
      <p className="mb-4 max-w-prose text-sm text-muted">
        Sorted like a medal table: titles first, then runner-up and third-place finishes, then regular-season win %. Form is each season’s final place; a hollow dot is a season still being played.
      </p>
      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="smallcaps border-b border-rule text-muted">
              <th scope="col" aria-sort={sorter.ariaSort("rank")} className="w-8 py-2 pl-3 text-left font-normal sm:w-10 sm:pl-4">
                <SortButton s={sorter} col="rank" first="asc"><span aria-hidden>#</span><span className="sr-only">Rank</span></SortButton>
              </th>
              <th scope="col" aria-sort={sorter.ariaSort("name")} className="py-2 text-left font-normal">
                <SortButton s={sorter} col="name" first="asc">Manager</SortButton>
              </th>
              <th scope="col" aria-sort={sorter.ariaSort("form")} className="py-2 font-normal">
                <SortButton s={sorter} col="form" first="asc">
                  Form <span className="hidden normal-case tracking-normal sm:inline">{span}</span>
                </SortButton>
              </th>
              <th scope="col" aria-sort={sorter.ariaSort("yrs")} className="hidden py-2 font-normal sm:table-cell">
                <SortButton s={sorter} col="yrs">
                  <abbr title="Seasons in the league" className="no-underline">Yrs</abbr>
                </SortButton>
              </th>
              <th scope="col" aria-sort={sorter.ariaSort("wl")} className="hidden py-2 font-normal sm:table-cell">
                <SortButton s={sorter} col="wl">W–L</SortButton>
              </th>
              <th scope="col" aria-sort={sorter.ariaSort("pct")} className="hidden py-2 font-normal sm:table-cell">
                <SortButton s={sorter} col="pct">Win %</SortButton>
              </th>
              <th scope="col" aria-sort={sorter.ariaSort("first")} className="w-9 py-2 font-normal sm:w-14">
                <SortButton s={sorter} col="first" className="text-gold-ink">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M8 21h8M12 16v5M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3" />
                  </svg>
                  <span className="sr-only">Championships</span>
                </SortButton>
              </th>
              <th scope="col" aria-sort={sorter.ariaSort("second")} className="w-9 py-2 font-normal sm:w-14">
                <SortButton s={sorter} col="second">2nd</SortButton>
              </th>
              <th scope="col" aria-sort={sorter.ariaSort("third")} className="w-10 py-2 pr-3 font-normal sm:w-16 sm:pr-4">
                <SortButton s={sorter} col="third">3rd</SortButton>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {sorted.map((r) => {
              const mine = r.owner === myOwner;
              return (
                <tr key={r.owner} className={`text-center ${mine ? "bg-gold-soft/60" : ""}`}>
                  <td className="py-2.5 pl-3 text-left font-display text-lg font-semibold text-muted sm:pl-4">{r.rank}</td>
                  <td className="max-w-0 py-2.5 text-left">
                    <ManagerTag m={who(r.owner)} size={24} />
                    {/* regular-season win %, out of 100 */}
                    <span className="mt-1 ml-8 block h-1 overflow-hidden rounded-full bg-rule/60" aria-hidden>
                      <span className="block h-full rounded-full bg-field/70" style={{ width: `${r.pct * 100}%` }} />
                    </span>
                    <div className="mt-0.5 whitespace-nowrap pl-8 text-xs text-muted tabular-nums sm:hidden">
                      {r.c.reg.w}–{r.c.reg.l} · {(r.pct * 100).toFixed(1)}%
                    </div>
                  </td>
                  <td className="px-1 py-2.5 sm:px-2">
                    <Form c={r.c} years={years} />
                  </td>
                  <td className="hidden py-2.5 tabular-nums sm:table-cell">{r.c.years.length}</td>
                  <td className="hidden py-2.5 tabular-nums sm:table-cell">
                    {r.c.reg.w}–{r.c.reg.l}
                    {r.c.reg.t ? `–${r.c.reg.t}` : ""}
                  </td>
                  <td className="hidden py-2.5 tabular-nums sm:table-cell">{(r.pct * 100).toFixed(1)}%</td>
                  <td className="py-2.5">{medal(r.firsts, "text-gold-ink")}</td>
                  <td className="py-2.5">{medal(r.seconds, "text-ink")}</td>
                  <td className="py-2.5 pr-3 sm:pr-4">{medal(r.thirds, "text-ink")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </section>
  );
}

/** A tiny finish line, one point per season: higher is better, gold for a title, brick for last. */
function Form({ c, years }: { c: Career; years: string[] }) {
  const W = 48;
  const H = 28;
  const teams = Math.max(...c.years.map((y) => y.teams));
  const x = (season: string) => (years.length > 1 ? 4 + (years.indexOf(season) / (years.length - 1)) * (W - 8) : W / 2);
  const pts = c.years.map((y) => {
    const finish = y.place ?? y.reg?.rank ?? teams;
    return { y, finish, cx: x(y.season), cy: 4 + ((finish - 1) / Math.max(1, teams - 1)) * (H - 8), done: !!y.place };
  });
  const label = pts.map((p) => `${p.y.season}: ${ordinal(p.finish)}${p.done ? "" : " so far"}`).join(", ");
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="mx-auto overflow-visible">
      <title>{label}</title>
      <line x1="2" x2={W - 2} y1={H / 2} y2={H / 2} stroke="var(--color-rule)" strokeDasharray="2 3" />
      {pts.length > 1 && <polyline points={pts.map((p) => `${p.cx},${p.cy}`).join(" ")} fill="none" stroke="var(--color-muted)" strokeWidth="1.5" />}
      {pts.map((p) => {
        const color = p.finish === 1 && p.done ? "var(--color-gold)" : p.finish === p.y.teams && p.done ? "var(--color-brick)" : "var(--color-ink)";
        return <circle key={p.y.season} cx={p.cx} cy={p.cy} r={3.5} fill={p.done ? color : "var(--color-card)"} stroke={color} strokeWidth="1.5" />;
      })}
    </svg>
  );
}
