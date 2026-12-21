"use client";
import Link from "next/link";
import { useIdentity } from "@/components/identity";
import { ManagerFile } from "@/components/manager-file";
import { WeeklyChart } from "@/components/weekly-chart";
import { Avatar, Card, ErrorCard, Loading, PlayerRow, SectionTitle } from "@/components/ui";
import { fmtPts, inSentence, ordinal, record, usePickTable, useTeams } from "@/lib/league";
import { usePlayers } from "@/lib/sleeper";

import { POSITIONS as POS_ORDER } from "@/lib/format";
const SLOT_LABEL: Record<string, string> = { SUPER_FLEX: "SF", FLEX: "FLX", REC_FLEX: "RFX", WRRB_FLEX: "W/R" };

/** embedded: shown inside the Teams page list, which already shows the team's name and avatar. */
export function TeamView({ rosterId, embedded = false }: { rosterId: number; embedded?: boolean }) {
  const { me } = useIdentity();
  const { league, byRoster, error, isLoading } = useTeams();
  const { data: players } = usePlayers();
  const picks = usePickTable();

  if (error) return <ErrorCard error={error} />;
  if (isLoading || !league) return <Loading />;
  const team = byRoster.get(rosterId);
  if (!team)
    return (
      <p className="text-muted">
        No team lives here. The league has {byRoster.size} teams;{" "}
        <Link href="/" className="font-semibold text-ink underline underline-offset-4">pick one from the standings</Link>.
      </p>
    );

  const r = team.roster;
  const starters = r.starters ?? [];
  const taxi = r.taxi ?? [];
  const ir = r.reserve ?? [];
  const elsewhere = new Set([...starters, ...taxi, ...ir]);
  const bench = (r.players ?? []).filter((id) => !elsewhere.has(id));
  const slots = league.roster_positions.filter((s) => s !== "BN");

  const benchByPos = POS_ORDER.map((pos) => ({
    pos,
    ids: bench.filter((id) => players?.[id]?.p === pos).sort((a, b) => (players?.[a]?.n ?? "").localeCompare(players?.[b]?.n ?? "")),
  })).filter((g) => g.ids.length);
  const unknownBench = players ? bench.filter((id) => !POS_ORDER.includes(players[id]?.p ?? "")) : [];

  // A roster's average age (kickers and team defenses would skew the dynasty age signal) and its QB/RB/WR/TE counts
  const shape = (ids: string[]) => {
    const ages = ids
      .filter((id) => !["K", "DEF"].includes(players?.[id]?.p ?? ""))
      .map((id) => players?.[id]?.a)
      .filter((a): a is number => !!a);
    return {
      age: ages.length ? ages.reduce((s, a) => s + a, 0) / ages.length : null,
      counts: POS_ORDER.slice(0, 4).map((pos) => [pos, ids.filter((id) => players?.[id]?.p === pos).length] as const),
    };
  };
  const { age, counts } = shape(r.players ?? []);
  const avgAge = age == null ? "–" : age.toFixed(1);

  const owned = picks.cells?.filter((c) => c.owner === rosterId) ?? [];
  const owed = picks.cells?.filter((c) => c.original === rosterId && c.owner !== rosterId) ?? [];
  const isMine = me === rosterId;
  // League averages, for the chips under each stat
  const all = [...byRoster.values()];
  const avg = (ns: number[]) => ns.reduce((a, n) => a + n, 0) / ns.length;
  const leaguePf = avg(all.map((t) => t.pf));
  const leaguePa = avg(all.map((t) => t.pa));
  const leagueAges = players ? all.map((t) => shape(t.roster.players ?? []).age).filter((a): a is number => a != null) : [];
  const leagueAge = leagueAges.length ? avg(leagueAges) : null;
  const pct = (v: number, base: number) => Math.round(((v - base) / base) * 100);
  const arrow = (n: number) => (n === 0 ? "avg" : `${n > 0 ? "▲" : "▼"} ${Math.abs(n)}%`);
  // tone: good (green), bad (red) or plain; PA and age are neither good nor bad on their own
  const chips: Record<string, { text: string; full: string; tone: "good" | "bad" | "plain" } | undefined> = {
    PF: leaguePf ? { text: arrow(pct(team.pf, leaguePf)), full: `${Math.abs(pct(team.pf, leaguePf))}% ${team.pf >= leaguePf ? "above" : "below"} the league average`, tone: team.pf >= leaguePf ? "good" : "bad" } : undefined,
    PA: leaguePa ? { text: arrow(pct(team.pa, leaguePa)), full: `${Math.abs(pct(team.pa, leaguePa))}% ${team.pa >= leaguePa ? "above" : "below"} the league average`, tone: "plain" } : undefined,
    "Avg age": age != null && leagueAge != null ? { text: `${age >= leagueAge ? "+" : "−"}${Math.abs(age - leagueAge).toFixed(1)}y`, full: `${Math.abs(age - leagueAge).toFixed(1)} years ${age >= leagueAge ? "older" : "younger"} than the league average`, tone: "plain" } : undefined,
  };
  const TONE = { good: "bg-field-soft text-field", bad: "bg-brick-soft text-brick", plain: "bg-ink/10 text-muted" };

  // Scouting a rival: how this roster differs from yours, for sizing up a trade
  const myTeam = me != null && !isMine ? byRoster.get(me) : undefined;
  const versus = (() => {
    if (!myTeam || !players) return undefined;
    const mine = shape(myTeam.roster.players ?? []);
    const signed = (n: number) => `${n > 0 ? "+" : "−"}${Math.abs(n)}`;
    const parts: string[] = [];
    if (age != null && mine.age != null && Math.abs(age - mine.age) >= 0.1)
      parts.push(`${Math.abs(age - mine.age).toFixed(1)} yrs ${age > mine.age ? "older" : "younger"}`);
    counts.forEach(([pos, n], i) => n !== mine.counts[i][1] && parts.push(`${signed(n - mine.counts[i][1])} ${pos}`));
    if (picks.cells) {
      const d = owned.length - picks.cells.filter((c) => c.owner === me).length;
      if (d) parts.push(`${Math.abs(d)} ${d > 0 ? "more" : "fewer"} ${Math.abs(d) === 1 ? "pick" : "picks"}`);
    }
    return parts.length ? parts.join(" · ") : "Same shape as yours";
  })();
  const filled = starters.filter((id) => id !== "0").length;
  const sparse = filled < slots.length / 2; // bye week or abandoned lineup: don't lead with a wall of empty rows
  const slotList = (
    <ul className="divide-y divide-rule/70">
      {starters.map((id, i) =>
        id === "0" ? (
          <li key={i} className="flex items-center gap-3 py-2.5 text-muted">
            <span className="smallcaps w-8">{SLOT_LABEL[slots[i]] ?? slots[i]}</span>
            <span className="italic">Empty slot</span>
          </li>
        ) : (
          <PlayerRow key={id} id={id} players={players} slot={SLOT_LABEL[slots[i]] ?? slots[i]} />
        )
      )}
    </ul>
  );

  return (
    <>
      {/* Team header */}
      <header className={embedded ? "mb-6" : "mb-8 animate-rise"}>
        {!embedded && (
        <div className="flex items-center gap-4 sm:gap-6">
          <Avatar src={team.avatar} name={team.name} size={76} className="ring-4 ring-card" />
          <div className="min-w-0">
            <h1 className="font-display text-3xl font-bold leading-tight tracking-tight break-words sm:text-5xl">{team.name}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
              <span>@{team.owner}</span>
              <span aria-hidden>·</span>
              <span className="font-semibold text-brick">
                {/* Once the regular season is over, rank is a playoff seed, not a finish */}
                {ordinal(team.rank)} {Number(league.settings.last_scored_leg ?? 0) >= Number(league.settings.playoff_week_start ?? 15) - 1 ? "seed" : "place"}
              </span>
              {isMine && <span className="smallcaps rounded bg-ink px-1.5 py-0.5 text-[11px] text-paper">Your team</span>}
            </div>
          </div>
        </div>
        )}
        <dl className={`${embedded ? "" : "mt-6 "}grid grid-cols-4 divide-x divide-rule rounded-2xl border border-rule bg-card py-3 text-center`}>
          {[
            ["Record", record(team), "Wins and losses"],
            ["PF", fmtPts(team.pf), "Points for"],
            ["PA", fmtPts(team.pa), "Points against"],
            ["Avg age", avgAge, "Average age, not counting kickers and defenses"],
          ].map(([k, v, full]) => (
            <div key={k} className="px-1">
              <dt className="smallcaps text-muted">
                <abbr title={full} className="no-underline">{k}</abbr>
              </dt>
              <dd className="font-display text-lg font-semibold sm:text-2xl">{v}</dd>
              {chips[k] && (
                <dd className={`mt-1 inline-block rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${TONE[chips[k].tone]}`}>
                  <span aria-hidden>{chips[k].text}</span>
                  <span className="sr-only">{chips[k].full}</span>
                </dd>
              )}
            </div>
          ))}
        </dl>
        <p className="mt-2 text-[11px] text-muted">Chips compare with the league average.</p>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          {counts.map(([pos, n]) => (
            <span key={pos}>
              <span className="font-semibold text-ink">{n}</span> {pos}
            </span>
          ))}
          <span>
            <span className="font-semibold text-ink">{r.players?.length ?? 0}</span> total
          </span>
          <Link href={`/transactions?team=${rosterId}`} className="-my-3 ml-auto inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-2">
            Trades and pickups
          </Link>
        </div>
        {versus && myTeam && (
          <p className="mt-2 text-xs text-muted">
            <span className="font-semibold text-ink">Next to {inSentence(myTeam.name)}:</span> {versus}
          </p>
        )}
      </header>

      <div className="mb-6">
        {r.owner_id && <WeeklyChart owner={r.owner_id} />}
      </div>

      {/* One grid so phone order (picks first, for trade research) matches DOM order; desktop puts picks/taxi/IR in the side column. */}
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem] lg:grid-rows-[auto_auto_auto_auto_1fr]">
        <div className="lg:col-start-2 lg:row-start-1">
          <Card className="p-4 sm:p-5">
            <SectionTitle aside={<Link href="/picks" className="-my-3 inline-flex min-h-11 items-center underline underline-offset-2">Pick board</Link>}>Future picks</SectionTitle>
            {!picks.seasons ? (
              <div className="skeleton h-24" />
            ) : (
              <div className="space-y-4">
                {picks.seasons.map((season) => {
                  const list = owned.filter((c) => c.season === season).sort((a, b) => a.round - b.round);
                  return (
                    <div key={season}>
                      <div className="flex items-baseline justify-between">
                        <span className="font-display text-lg font-semibold">{season}</span>
                        <span className="text-xs text-muted">{list.length} {list.length === 1 ? "pick" : "picks"}</span>
                      </div>
                      <ul className="mt-1 flex flex-wrap gap-1.5">
                        {list.map((c) => {
                          const via = c.original !== rosterId ? byRoster.get(c.original) : undefined;
                          return (
                            <li
                              key={`${c.round}-${c.original}`}
                              className={`rounded-lg border px-2 py-1 text-xs ${via ? "border-gold/50 bg-gold-soft" : "border-rule bg-paper"}`}
                            >
                              <span className="font-bold">R{c.round}</span>
                              {via && <span className="text-muted"> via {via.name}</span>}
                            </li>
                          );
                        })}
                        {!list.length && <li className="text-xs text-muted">None. Sold for parts.</li>}
                      </ul>
                    </div>
                  );
                })}
                {owed.length > 0 && (
                  <div className="border-t border-rule pt-3">
                    <div className="smallcaps text-muted">Traded away</div>
                    <ul className="mt-1 divide-y divide-rule/60 text-sm">
                      {owed
                        .sort((a, b) => a.season.localeCompare(b.season) || a.round - b.round)
                        .map((c) => (
                          <li key={`${c.season}-${c.round}`}>
                            <Link
                              href={`/team/${c.owner}`}
                              className="flex min-h-9 items-center justify-between gap-2 hover:text-ink"
                            >
                              <span className="font-medium">
                                {c.season} R{c.round}
                              </span>
                              <span className="truncate text-muted">→ {byRoster.get(c.owner)?.name}</span>
                            </Link>
                          </li>
                        ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6 lg:col-start-1 lg:row-span-5 lg:row-start-1">
          <Card className="p-4 sm:p-6">
            <SectionTitle aside={`${filled}/${slots.length}`}>Starting lineup</SectionTitle>
            {!starters.length ? (
              <p className="text-sm text-muted">No lineup set. Bold strategy.</p>
            ) : sparse ? (
              <>
                <p className="text-sm text-muted">
                  Only {filled} of {slots.length} slots filled this week. Either a playoff bye or a very bold strategy.
                </p>
                {filled > 0 && (
                  <ul className="mt-1 divide-y divide-rule/70">
                    {starters.map((id, i) =>
                      id === "0" ? null : <PlayerRow key={id} id={id} players={players} slot={SLOT_LABEL[slots[i]] ?? slots[i]} />
                    )}
                  </ul>
                )}
                <details className="group mt-1 border-t border-rule/70">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                    <span aria-hidden className="transition group-open:rotate-90">›</span>
                    <span className="group-open:hidden">Show all {slots.length} slots</span>
                    <span className="hidden group-open:inline">Hide empty slots</span>
                  </summary>
                  {slotList}
                </details>
              </>
            ) : (
              slotList
            )}
          </Card>

          <Card className="p-4 sm:p-6">
            <SectionTitle aside={`${bench.length} players`}>Bench</SectionTitle>
            <div className="space-y-4">
              {benchByPos.map((g) => (
                <div key={g.pos}>
                  <div className="smallcaps text-muted">{g.pos}</div>
                  <ul className="divide-y divide-rule/70">
                    {g.ids.map((id) => <PlayerRow key={id} id={id} players={players} />)}
                  </ul>
                </div>
              ))}
              {unknownBench.length > 0 && (
                <ul className="divide-y divide-rule/70">
                  {unknownBench.map((id) => <PlayerRow key={id} id={id} players={players} />)}
                </ul>
              )}
            </div>
          </Card>
        </div>
        <div className="lg:col-start-2">
          <Card className="p-4 sm:p-5">
            <SectionTitle aside={`${taxi.length}/${league.settings.taxi_slots ?? 4}`}>Taxi squad</SectionTitle>
            {taxi.length ? (
              <ul className="divide-y divide-rule/70">{taxi.map((id) => <PlayerRow key={id} id={id} players={players} />)}</ul>
            ) : (
              <p className="text-sm text-muted">Empty. Nobody stashed here.</p>
            )}
          </Card>
        </div>
        <div className="lg:col-start-2">
          <Card className="p-4 sm:p-5">
            <SectionTitle aside={ir.length}>Injured reserve</SectionTitle>
            {ir.length ? (
              <ul className="divide-y divide-rule/70">{ir.map((id) => <PlayerRow key={id} id={id} players={players} />)}</ul>
            ) : (
              <p className="text-sm text-muted">Nobody hurt. Enjoy it while it lasts.</p>
            )}
          </Card>
        </div>
        {/* Last on phones: the roster and picks are what trade research comes for */}
        {team.roster.owner_id && (
          <div className="lg:col-start-2">
            <ManagerFile ownerId={team.roster.owner_id} />
          </div>
        )}
      </div>
    </>
  );
}
