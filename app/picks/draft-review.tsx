"use client";
import { useState } from "react";
import { Card, ErrorCard, Loading, ManagerTag, PosChip, SectionTitle, SortButton, TeamLogo, useSort } from "@/components/ui";
import { POSITIONS as POS_ORDER, pickLabel } from "@/lib/format";
import { fmtPts, fmtSigned, inSentence, useHistory, useTeams } from "@/lib/league";
import { gradeRookies } from "@/lib/moves";
import { useDraft, type Players } from "@/lib/sleeper";
import { gradeDraft, type SeasonInput } from "@/lib/stats";
import { DraftHeat } from "./draft-heat";

const LIST_PREVIEW = 30;

const VERDICT: Record<string, string[]> = {
  A: [
    "Nailed it. Frame this one.",
    "The scouting department gets a raise and a corner office.",
    "Somebody watched the tape. All of it.",
  ],
  B: [
    "Solid. Unspectacular, like a Thursday night game.",
    "A couple of keepers and nothing embarrassing. Respectable work.",
    "Did the homework, skipped the extra credit.",
  ],
  C: [
    "Some hits, some misses, a lot of hoping.",
    "Thrown at the wall. Some of it is still stuck.",
    "Mock drafts were consulted. Maybe the wrong ones.",
  ],
  D: [
    "The scouting department has been let go.",
    "Drafted on vibes. The vibes were off.",
    "Let’s just say the taxi squad has room.",
  ],
};
const verdict = (grade: string, rid: number, season: string) => {
  const list = VERDICT[grade[0]];
  return list[(rid + Number(season)) % list.length];
};

/** A finished draft, graded: steals, busts, a report card per team and the full pick list. */
export function DraftReview({ season, seasons, players }: { season: SeasonInput; seasons: SeasonInput[]; players: Players }) {
  const { data, error, isLoading } = useDraft(season.leagueId);
  const { who, myOwner } = useHistory();
  const { byRoster } = useTeams();
  const [showAll, setShowAll] = useState(false);
  const sorter = useSort<"pick" | "player" | "team" | "pos" | "pts" | "poe">("pick", "asc");

  if (error) return <ErrorCard error={error} />;
  if (isLoading) return <Loading rows={6} />;
  if (!data || !data.picks.length) return <Card className="p-6 text-muted">No draft on Sleeper for {season.season}.</Card>;

  const { draft, picks } = data;
  const perRound = picks.filter((p) => p.round === 1).length || season.owner.size;
  const since = seasons.filter((s) => Number(s.season) >= Number(season.season));
  const years = since.map((s) => s.season).sort();
  const yearText = years.length > 1 ? `${years[0]}–${years[years.length - 1]}` : years[0];
  const { rows, teams } = gradeRookies(picks, season.season, seasons, players);
  const meta = new Map(picks.map((p) => [p.pick_no, p]));
  const nameOf = (pickNo: number, id: string) => {
    const m = meta.get(pickNo)?.metadata;
    return `${m?.first_name ?? ""} ${m?.last_name ?? ""}`.trim() || players[id]?.n || "Unknown player";
  };
  const teamOf = (pickNo: number, id: string) => players[id]?.t ?? meta.get(pickNo)?.metadata.team;
  const manager = (rid: number) => who(season.owner.get(rid) ?? "");
  const isMine = (rid: number) => !!myOwner && season.owner.get(rid) === myOwner;
  const label = (r: { round: number; pick_no: number }) => pickLabel(r.round, r.pick_no, perRound);
  const stillHere = (rid: number, ids: string[]) => {
    const current = manager(rid).rosterId;
    const roster = new Set(current ? byRoster.get(current)?.roster.players ?? [] : []);
    return ids.filter((id) => roster.has(id)).length;
  };
  const viaCount = (rid: number) =>
    picks.filter((p) => p.roster_id === rid && draft.slot_to_roster_id?.[String(p.draft_slot)] && draft.slot_to_roster_id[String(p.draft_slot)] !== p.roster_id).length;

  const byPoe = [...rows].sort((a, b) => b.poe - a.poe);
  const steals = byPoe.slice(0, 5);
  const busts = byPoe.slice(-5).reverse();
  const keep = teams.map((t) => ({ rid: t.rid, kept: stillHere(t.rid, t.picks.map((p) => p.player_id)), n: t.picks.length }));
  const keepSorted = [...keep].sort((a, b) => b.kept / b.n - a.kept / a.n);
  const dealer = [...teams].map((t) => ({ rid: t.rid, n: viaCount(t.rid) })).sort((a, b) => b.n - a.n)[0];
  const firsts = POS_ORDER.map((pos) => rows.find((r) => r.pos === pos)).filter((r) => !!r);

  const sorted = sorter.apply(rows, {
    pick: (r) => r.pick_no,
    player: (r) => nameOf(r.pick_no, r.player_id).toLowerCase(),
    team: (r) => manager(r.roster_id).name.toLowerCase(),
    pos: (r) => r.posFinish - r.posDrafted,
    pts: (r) => r.pts,
    poe: (r) => r.poe,
  });
  // The board ranks by career points alone (no dynasty outlook), each pick against its slot at its position
  const heat = gradeDraft(rows, new Map(rows.map((r) => [r.player_id, r.pts]))).rows.map((r) => ({
    pick_no: r.pick_no,
    round: r.round,
    slot: meta.get(r.pick_no)?.draft_slot ?? ((r.pick_no - 1) % perRound) + 1,
    pos: r.pos,
    pts: r.pts,
    poe: r.poe,
    name: nameOf(r.pick_no, r.player_id),
    manager: manager(r.roster_id).name,
    mine: isMine(r.roster_id),
    label: label(r),
  }));
  const listed = showAll ? sorted : sorted.slice(0, LIST_PREVIEW);

  const pickLine = (r: (typeof rows)[number]) => (
    <li key={r.pick_no} className="flex items-center gap-3 py-2.5">
      <span className="w-11 shrink-0 font-semibold tabular-nums text-muted">{label(r)}</span>
      <PosChip pos={r.pos} />
      <TeamLogo team={teamOf(r.pick_no, r.player_id)} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{nameOf(r.pick_no, r.player_id)}</div>
        <div className="truncate text-xs text-muted">
          {manager(r.roster_id).name} · taken {r.pos}
          {r.posDrafted}, finished {r.pos}
          {r.posFinish}
        </div>
      </div>
      <span className={`shrink-0 font-display text-lg font-semibold tabular-nums ${r.poe >= 0 ? "text-field" : "text-brick"}`}>
        {fmtSigned(r.poe)}
      </span>
    </li>
  );

  return (
    <div className="space-y-10">
      <p className="max-w-prose text-sm text-muted">
        {draft.settings.rounds}-round {draft.type} draft, {picks.length} picks. Every pick is measured against its slot: the fifth WR taken is
        compared with the fifth-most-valuable WR this draft produced. Value is regular-season points ({yearText}, wherever the player ended
        up) plus his dynasty outlook: points per game over a waiver-level player, stretched over the next three seasons by age, team, injury and
        depth chart.
      </p>

      <DraftHeat picks={heat} rounds={draft.settings.rounds} perRound={perRound} />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 [&>*]:min-w-0">
        <Card className="p-4 sm:p-5">
          <SectionTitle aside="most points over their slot">Steals</SectionTitle>
          <ol className="divide-y divide-rule text-sm">
            {steals.map(pickLine)}
          </ol>
        </Card>
        <Card className="p-4 sm:p-5">
          <SectionTitle aside="furthest under their slot">Busts</SectionTitle>
          <ol className="divide-y divide-rule text-sm">
            {busts.map(pickLine)}
          </ol>
        </Card>
      </div>

      <section>
        <SectionTitle aside="graded against the rest of the league">Report cards</SectionTitle>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 [&>*]:min-w-0">
          {teams.map((t) => {
            const k = keep.find((x) => x.rid === t.rid)!;
            const mix = POS_ORDER.map((pos) => [pos, t.picks.filter((p) => p.pos === pos).length] as const).filter(([, n]) => n);
            return (
              <Card key={t.rid} className={`p-4 sm:p-5 ${isMine(t.rid) ? "ring-2 ring-gold" : ""}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <ManagerTag m={manager(t.rid)} size={28} className="font-display text-lg italic" />
                    <p className="mt-1 text-sm text-muted">{verdict(t.grade, t.rid, season.season)}</p>
                  </div>
                  <div
                    className={`grid h-14 w-14 shrink-0 place-items-center rounded-xl font-display text-2xl font-semibold ${
                      t.grade[0] === "A" ? "bg-field text-paper" : t.grade[0] === "D" ? "bg-brick text-paper" : t.grade[0] === "C" ? "bg-gold-soft text-ink" : "bg-rule text-ink"
                    }`}
                    aria-label={`Grade ${t.grade}`}
                  >
                    {t.grade}
                  </div>
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-3 border-y border-rule py-3 text-sm">
                  <div>
                    <dt className="smallcaps text-muted">Vs. slot</dt>
                    <dd className={`font-display text-lg font-semibold tabular-nums ${t.poe >= 0 ? "text-field" : "text-brick"}`}>
                      {fmtSigned(t.poe)}
                    </dd>
                  </div>
                  <div>
                    <dt className="smallcaps text-muted">Class points</dt>
                    <dd className="font-display text-lg font-semibold tabular-nums">{fmtPts(t.pts)}</dd>
                  </div>
                  <div>
                    <dt className="smallcaps text-muted">Still here</dt>
                    <dd className="font-display text-lg font-semibold tabular-nums">
                      {k.kept}/{k.n}
                    </dd>
                  </div>
                </dl>
                <dl className="mt-3 space-y-1.5 text-sm">
                  <div className="flex gap-2">
                    <dt className="w-16 shrink-0 text-muted">Best</dt>
                    <dd className="min-w-0">
                      <strong>{nameOf(t.best.pick_no, t.best.player_id)}</strong> at {label(t.best)}, {t.best.pos}
                      {t.best.posDrafted} → {t.best.pos}
                      {t.best.posFinish}
                    </dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-16 shrink-0 text-muted">Worst</dt>
                    <dd className="min-w-0">
                      <strong>{nameOf(t.worst.pick_no, t.worst.player_id)}</strong> at {label(t.worst)}, {t.worst.pos}
                      {t.worst.posDrafted} → {t.worst.pos}
                      {t.worst.posFinish}
                    </dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-16 shrink-0 text-muted">Took</dt>
                    <dd>{mix.map(([pos, n]) => `${n} ${pos}`).join(" · ")}</dd>
                  </div>
                </dl>
              </Card>
            );
          })}
        </div>
      </section>

      <section>
        <SectionTitle>Draft notes</SectionTitle>
        <Card className="divide-y divide-rule text-sm">
          <div className="px-4 py-3 sm:px-5">
            <div className="smallcaps mb-2 text-muted">First off the board</div>
            <ul className="grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2 [&>*]:min-w-0">
              {firsts.map((r) => (
                <li key={r.pos} className="flex items-center gap-2">
                  <PosChip pos={r.pos} />
                  <TeamLogo team={teamOf(r.pick_no, r.player_id)} />
                  <span className="min-w-0 truncate">
                    <strong>{nameOf(r.pick_no, r.player_id)}</strong> <span className="text-muted">at {label(r)} by {manager(r.roster_id).name}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          {dealer && dealer.n > 0 && (
            <p className="px-4 py-3 sm:px-5">
              <strong>Draft-day dealer:</strong> {inSentence(manager(dealer.rid).name)} made {dealer.n} {dealer.n === 1 ? "pick" : "picks"} with slots that started out as someone else’s.
            </p>
          )}
          <p className="px-4 py-3 sm:px-5">
            <strong>Most loyal:</strong> {inSentence(manager(keepSorted[0].rid).name)} still rosters {keepSorted[0].kept} of {keepSorted[0].n}.{" "}
            <strong>Least attached:</strong> {inSentence(manager(keepSorted[keepSorted.length - 1].rid).name)} kept {keepSorted[keepSorted.length - 1].kept} of{" "}
            {keepSorted[keepSorted.length - 1].n}.
          </p>
        </Card>
      </section>

      <section>
        <SectionTitle aside={`${rows.length} picks`}>Every pick</SectionTitle>
        <Card className="overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="smallcaps border-b border-rule text-left text-muted">
                <th scope="col" aria-sort={sorter.ariaSort("pick")} className="w-14 py-2 pl-4 font-normal">
                  <SortButton s={sorter} col="pick" first="asc">Pick</SortButton>
                </th>
                <th scope="col" aria-sort={sorter.ariaSort("player")} className="py-2 font-normal">
                  <SortButton s={sorter} col="player" first="asc">Player</SortButton>
                </th>
                <th scope="col" aria-sort={sorter.ariaSort("team")} className="hidden py-2 font-normal md:table-cell">
                  <SortButton s={sorter} col="team" first="asc">Team</SortButton>
                </th>
                <th scope="col" aria-sort={sorter.ariaSort("pos")} className="hidden w-px whitespace-nowrap py-2 pr-3 font-normal sm:table-cell">
                  <SortButton s={sorter} col="pos">
                    <abbr title="Position rank when drafted, then where he ranks by value" className="no-underline">Taken → finished</abbr>
                  </SortButton>
                </th>
                <th scope="col" aria-sort={sorter.ariaSort("pts")} className="hidden w-px whitespace-nowrap py-2 pr-3 text-right font-normal sm:table-cell">
                  <SortButton s={sorter} col="pts">Pts</SortButton>
                </th>
                <th scope="col" aria-sort={sorter.ariaSort("poe")} className="w-px whitespace-nowrap py-2 pr-4 text-right font-normal">
                  <SortButton s={sorter} col="poe">
                    <abbr title="Value (points plus dynasty outlook) over what this slot at this position returned" className="no-underline">Vs. slot</abbr>
                  </SortButton>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {listed.map((r) => (
                <tr key={r.pick_no} className={isMine(r.roster_id) ? "bg-gold-soft/50" : undefined}>
                  <td className="py-2 pl-4 font-semibold tabular-nums text-muted">{label(r)}</td>
                  <td className="max-w-0 py-2">
                    <div className="flex items-center gap-2">
                      <PosChip pos={r.pos} />
                      <TeamLogo team={teamOf(r.pick_no, r.player_id)} />
                      <span className="truncate font-medium">{nameOf(r.pick_no, r.player_id)}</span>
                    </div>
                    <div className="mt-0.5 truncate pl-11 text-xs text-muted md:hidden">
                      {manager(r.roster_id).name}
                      <span className="sm:hidden">
                        {" "}
                        · {r.pos}
                        {r.posDrafted} → {r.pos}
                        {r.posFinish}
                      </span>
                    </div>
                  </td>
                  <td className="hidden max-w-0 truncate py-2 md:table-cell">{manager(r.roster_id).name}</td>
                  <td className="hidden whitespace-nowrap py-2 pr-3 tabular-nums sm:table-cell">
                    {r.pos}
                    {r.posDrafted} → {r.pos}
                    {r.posFinish}
                  </td>
                  <td className="hidden py-2 pr-3 text-right tabular-nums sm:table-cell">{fmtPts(r.pts)}</td>
                  <td className={`whitespace-nowrap py-2 pr-4 text-right font-semibold tabular-nums ${r.poe >= 0 ? "text-field" : "text-brick"}`}>
                    {fmtSigned(r.poe)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > LIST_PREVIEW && (
            <button onClick={() => setShowAll(!showAll)} className="min-h-11 w-full border-t border-rule text-sm font-semibold hover:bg-paper/60">
              {showAll ? "Show fewer" : `Show all ${rows.length} picks`}
            </button>
          )}
        </Card>
      </section>
    </div>
  );
}
