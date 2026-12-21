"use client";
import Link from "next/link";
import { useState } from "react";
import { useIdentity } from "@/components/identity";
import { Avatar, Card, ErrorCard, Loading, PageHeader, SectionTitle, Segmented, SortButton, useSort } from "@/components/ui";
import { inSentence, useHistory, usePickTable, useTeams } from "@/lib/league";
import { DraftReview } from "./draft-review";

export default function PickBoard() {
  const { me } = useIdentity();
  const { teams, byRoster, error } = useTeams();
  const { seasons, rounds, cells, error: pickErr } = usePickTable();
  const history = useHistory();
  const [chosen, setChosen] = useState<string | null>(null);
  const [view, setView] = useState<"original" | "owner">("original");
  const sorter = useSort<string>("rank", "asc"); // "rank" (standings), "team", or "r<round>"

  if (error || pickErr) return <ErrorCard error={error || pickErr} />;
  if (!teams || !seasons || !cells || !rounds) return <Loading rows={10} />;

  // Finished drafts (from league history) sit before the future seasons in the same selector.
  const past = (history.seasons ?? []).filter((s) => Number(s.season) < Number(seasons[0])).sort((a, b) => Number(a.season) - Number(b.season));
  const season = chosen ?? seasons[0];
  const pastSeason = past.find((s) => s.season === season);
  const selector = (
    // one row that scrolls sideways on a phone, rather than five years wrapping into two
    <div className="-mx-4 max-w-[calc(100%+2rem)] overflow-x-auto px-4 sm:mx-0 sm:max-w-full sm:px-0">
      <Segmented label="Draft season" display scroll value={season} onChange={setChosen} dividerAt={past.length || undefined} options={[...past.map((s) => s.season), ...seasons].map((s) => [s, s] as const)} />
    </div>
  );

  if (pastSeason)
    return (
      <>
        <PageHeader title={`The ${season} draft, graded`}>
          Already happened, so now we get to judge it. Who found value, who reached, and whose picks are already gone.
        </PageHeader>
        <div className="mb-6">{selector}</div>
        {history.players ? <DraftReview season={pastSeason} seasons={history.seasons ?? []} players={history.players} /> : <Loading rows={6} />}
      </>
    );
  const roundList = Array.from({ length: rounds }, (_, i) => i + 1);
  const cell = (original: number, round: number) => cells.find((c) => c.season === season && c.original === original && c.round === round)!;
  const tradedCount = cells.filter((c) => c.season === season && c.owner !== c.original).length;

  const totals = teams
    .map((t) => ({ team: t, n: cells.filter((c) => c.owner === t.rosterId).length }))
    .sort((a, b) => b.n - a.n || a.team.name.localeCompare(b.team.name));
  const maxTotal = Math.max(...totals.map((t) => t.n), 1);
  const mineFirst = [...teams].sort((a, b) => Number(b.rosterId === me) - Number(a.rosterId === me) || a.rank - b.rank);
  const baseline = seasons.length * rounds;

  return (
    <>
      <PageHeader title="Pick Board">
        Who owns every rookie pick for the next {seasons.length} drafts. Gold picks have changed hands. Follow them to find
        out who’s rebuilding and who’s pretending not to. Earlier years grade drafts already made.
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        {selector}
        <span className="text-sm text-muted">{tradedCount} traded. Tap a gold pick to open its owner’s team.</span>
      </div>
      <Segmented
        label="Group picks by"
        value={view}
        onChange={setView}
        options={[["original", "Original team"], ["owner", "Who owns them"]]}
        className="mb-4 lg:hidden"
      />

      {/* Phones and tablets: one row per original team; traded picks are labeled chips so owners never hinge on recognizing an avatar */}
      <Card className={`mb-8 lg:hidden ${view === "owner" ? "hidden" : ""}`}>
        <ul className="divide-y divide-rule/70">
          {mineFirst.map((t) => {
            const row = roundList.map((r) => cell(t.rosterId, r));
            const traded = row.filter((c) => c.owner !== c.original);
            const kept = row.filter((c) => c.owner === c.original).map((c) => `R${c.round}`);
            return (
              <li key={t.rosterId} className={`px-4 py-3 ${t.rosterId === me ? "bg-gold-soft/40" : ""}`}>
                <Link href={`/team/${t.rosterId}`} className="flex min-h-11 items-center gap-2.5">
                  <Avatar src={t.avatar} name={t.name} size={28} />
                  <span className="font-semibold leading-tight">{t.name}</span>
                  {t.rosterId === me && <span className="smallcaps rounded bg-ink px-1.5 py-0.5 text-[11px] text-paper">You</span>}
                </Link>
                {traded.length > 0 && (
                  <ul className="mt-1 flex flex-wrap gap-2">
                    {traded.map((c) => {
                      const owner = byRoster.get(c.owner);
                      const mine = c.owner === me;
                      return (
                        <li key={c.round}>
                          <Link
                            href={`/team/${c.owner}`}
                            className={`inline-flex min-h-11 items-center gap-2 rounded-full border py-1 pl-1.5 pr-3 text-sm ${
                              mine ? "border-field bg-field text-paper" : "border-gold/60 bg-gold-soft"
                            }`}
                          >
                            <span className="font-bold">R{c.round}</span>
                            <span aria-hidden className={mine ? "text-paper/70" : "text-muted"}>→</span>
                            <Avatar src={owner?.avatar ?? null} name={owner?.name ?? "?"} size={22} />
                            <span className="font-semibold">{mine ? "You" : owner?.name}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <p className="mt-1.5 text-sm text-muted">
                  {kept.length === roundList.length
                    ? `Kept all ${roundList.length}.`
                    : kept.length
                      ? `Kept ${kept.join(", ")}.`
                      : "Kept none of them."}
                </p>
              </li>
            );
          })}
        </ul>
      </Card>

      {/* Phones, by owner: everything each team holds this draft, the answer to "what can they offer?" */}
      {view === "owner" && (
        <Card className="mb-8 lg:hidden">
          <ul className="divide-y divide-rule/70">
            {mineFirst.map((t) => {
              const held = cells.filter((c) => c.season === season && c.owner === t.rosterId).sort((a, b) => a.round - b.round || a.original - b.original);
              return (
                <li key={t.rosterId} className={`px-4 py-3 ${t.rosterId === me ? "bg-gold-soft/40" : ""}`}>
                  <Link href={`/team/${t.rosterId}`} className="flex min-h-11 items-center gap-2.5">
                    <Avatar src={t.avatar} name={t.name} size={28} />
                    <span className="font-semibold leading-tight">{t.name}</span>
                    {t.rosterId === me && <span className="smallcaps rounded bg-ink px-1.5 py-0.5 text-[11px] text-paper">You</span>}
                    <span className="ml-auto text-sm text-muted">{held.length} {held.length === 1 ? "pick" : "picks"}</span>
                  </Link>
                  {held.length ? (
                    <ul className="mt-1 flex flex-wrap gap-2">
                      {held.map((c) => {
                        const from = c.original !== t.rosterId ? byRoster.get(c.original) : undefined;
                        return (
                          <li key={`${c.round}-${c.original}`} className={`rounded-full border px-3 py-1.5 text-sm ${from ? "border-gold/60 bg-gold-soft" : "border-rule bg-paper"}`}>
                            <span className="font-bold">R{c.round}</span>
                            {from && <span className="text-muted"> from {from.name}</span>}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="mt-1.5 text-sm text-muted">No picks in this draft. Sold for parts.</p>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {/* Desktop: the full grid */}
      <Card className="mb-8 hidden overflow-x-auto lg:block">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-rule">
              <th scope="col" aria-sort={sorter.ariaSort("team")} className="smallcaps px-3 py-2.5 text-left font-semibold text-muted sm:px-5">
                <SortButton s={sorter} col="team" first="asc">Original team</SortButton>
              </th>
              {roundList.map((r) => (
                <th key={r} scope="col" aria-sort={sorter.ariaSort(`r${r}`)} className="smallcaps px-1 py-2.5 text-center font-semibold text-muted">
                  <SortButton s={sorter} col={`r${r}`} first="asc">Rd {r}</SortButton>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorter
              .apply(teams, {
                rank: (t) => t.rank,
                team: (t) => t.name.toLowerCase(),
                // Traded picks first, grouped by who owns them now; kept picks after.
                ...Object.fromEntries(
                  roundList.map((r) => [`r${r}`, (t: (typeof teams)[number]) => {
                    const c = cell(t.rosterId, r);
                    return c.owner === c.original ? "1" : `0${(byRoster.get(c.owner)?.name ?? "").toLowerCase()}`;
                  }])
                ),
              })
              .map((t) => (
              <tr key={t.rosterId} className={`border-b border-rule/60 last:border-0 ${t.rosterId === me ? "bg-gold-soft/40" : ""}`}>
                <th scope="row" className="px-3 py-2 text-left font-normal sm:px-5">
                  <Link href={`/team/${t.rosterId}`} className="flex items-center gap-2">
                    <Avatar src={t.avatar} name={t.name} size={26} />
                    <span className="max-w-[5.5rem] truncate font-semibold sm:max-w-[14rem]">{t.name}</span>
                  </Link>
                </th>
                {roundList.map((r) => {
                  const c = cell(t.rosterId, r);
                  const traded = c.owner !== c.original;
                  const owner = byRoster.get(c.owner);
                  const mine = c.owner === me;
                  return (
                    <td key={r} className="px-1 py-1.5 text-center">
                      {traded ? (
                        <Link
                          href={`/team/${c.owner}`}
                          title={`${season} round ${r}: owned by ${owner?.name}`}
                          className={`mx-auto flex w-fit items-center gap-1.5 rounded-full border p-1 transition hover:-translate-y-px sm:w-full sm:max-w-[9rem] sm:rounded-lg sm:px-2 ${
                            mine ? "border-field bg-field text-paper" : "border-gold/60 bg-gold-soft"
                          }`}
                        >
                          <Avatar src={owner?.avatar ?? null} name={owner?.name ?? "?"} size={24} />
                          <span className="sr-only sm:not-sr-only sm:truncate sm:text-xs sm:font-semibold">{owner?.name}</span>
                        </Link>
                      ) : (
                        <span
                          title={`${season} round ${r}: kept by ${t.name}`}
                          className={`mx-auto grid h-8 w-8 place-items-center rounded-full text-[11px] font-bold ${mine ? "bg-field text-paper" : "text-muted"}`}
                        >
                          {mine ? <span aria-hidden>You</span> : <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-muted" />}
                          <span className="sr-only">Kept by {t.name}</span>
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <SectionTitle aside={`${baseline} each to start`}>Picks held, {seasons[0]}–{seasons[seasons.length - 1]}</SectionTitle>
      <p className="mb-4 text-sm text-muted">{hoardLine(totals, baseline)}</p>
      <ol className="space-y-2">
        {totals.map(({ team, n }) => (
          <li key={team.rosterId} className="flex items-center gap-3">
            <Avatar src={team.avatar} name={team.name} size={24} />
            <span className={`min-w-0 flex-1 text-sm leading-tight sm:w-44 sm:flex-none sm:truncate ${team.rosterId === me ? "font-bold" : "font-medium"}`}>{team.name}</span>
            <span className="relative h-5 w-28 shrink-0 overflow-hidden rounded-full bg-rule/50 sm:w-auto sm:flex-1">
              <span
                className={`absolute inset-y-0 left-0 rounded-full ${n > baseline ? "bg-field" : n < baseline ? "bg-brick/80" : "bg-ink/40"}`}
                style={{ width: `${(n / maxTotal) * 100}%` }}
              />
              <span aria-hidden className="absolute inset-y-0 border-l-2 border-dashed border-ink/40" style={{ left: `${(baseline / maxTotal) * 100}%` }} />
            </span>
            <span className="w-8 text-right font-display text-lg font-semibold">{n}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

/** Data-true roast of the biggest hoarders and the most all-in teams (ties named together). */
function hoardLine(totals: { team: { name: string }; n: number }[], baseline: number) {
  const max = totals[0].n;
  const min = totals[totals.length - 1].n;
  if (max === min) return "Everyone still has exactly what they started with. Nobody here trades.";
  const names = (n: number) => {
    const list = totals.filter((t) => t.n === n).map((t) => inSentence(t.team.name));
    return list.length === 1 ? list[0] : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
  };
  const tied = (n: number) => totals.filter((t) => t.n === n).length > 1;
  const parts: string[] = [];
  if (max > baseline) parts.push(`${names(max)} ${tied(max) ? "are" : "is"} hoarding ${max}${tied(max) ? " each" : ""}.`);
  if (min < baseline) parts.push(`${names(min)} ${tied(min) ? "are" : "is"} down to ${min} and clearly going for it now.`);
  return parts.join(" ");
}
