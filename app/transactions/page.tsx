"use client";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useIdentity } from "@/components/identity";
import { Avatar, Card, ErrorCard, Loading, PageHeader, PosChip, SectionTitle, Segmented, TeamLogo } from "@/components/ui";
import { fmtPts, fmtSigned, inSentence, useGrades, useTeams, type Grades, type Pickup, type Team } from "@/lib/league";
import { gradeTrade, tradeLine, type Asset, type Tier, type TradeGrade } from "@/lib/moves";
import { usePlayers, useTransactions, type Players, type Transaction } from "@/lib/sleeper";

const date = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default function Transactions() {
  const { me } = useIdentity();
  const { byRoster, error: teamErr } = useTeams();
  const { data: players } = usePlayers();
  const { data: txs, error } = useTransactions();
  const grades = useGrades(txs);
  const name = (rid: number) => inSentence(byRoster.get(rid)?.name ?? "Somebody");
  const [tab, setTab] = useState<"trades" | "moves">("trades");
  // One team's moves, linkable as ?team=N (read after mount: a static export has no query string at build time)
  const [team, setTeam] = useState<number | null>(null);
  useEffect(() => {
    const n = Number(new URLSearchParams(location.search).get("team"));
    if (n) setTeam(n);
  }, []);
  const pickTeam = (v: string) => {
    const n = v ? Number(v) : null;
    setTeam(n);
    const url = new URL(location.href);
    if (n) url.searchParams.set("team", String(n));
    else url.searchParams.delete("team");
    history.replaceState(history.state, "", url);
  };

  if (error || teamErr) return <ErrorCard error={error || teamErr} />;

  const filtered = (txs ?? []).filter((t) => team == null || t.roster_ids.includes(team));
  const who = team == null ? undefined : team === me ? "you" : name(team);
  const trades = filtered.filter((t) => t.type === "trade");
  const moves = filtered.filter((t) => t.type !== "trade");
  const list = tab === "trades" ? trades : moves;

  return (
    <>
      <PageHeader title="Moves">
        Every trade, waiver claim and free-agent pickup this season, graded on the points that actually showed up. Receipts, basically.
      </PageHeader>

      <div className="sticky top-0 z-10 -mx-4 mb-5 flex flex-wrap items-center gap-2 bg-paper/90 px-4 py-2 backdrop-blur sm:static sm:mx-0 sm:bg-transparent sm:px-0 sm:backdrop-blur-none">
        <Segmented label="Show" value={tab} onChange={setTab} options={[["trades", `Trades · ${trades.length}`], ["moves", `Waivers & FA · ${moves.length}`]] as const} />
        <label className="ml-auto flex min-h-11 items-center gap-2 text-sm text-muted">
          <span className="sr-only sm:not-sr-only">Team</span>
          <select
            value={team ?? ""}
            onChange={(e) => pickTeam(e.target.value)}
            className="min-h-11 max-w-[11rem] truncate rounded-lg border border-rule bg-card px-3 text-sm font-semibold text-ink"
          >
            <option value="">All teams</option>
            {me != null && <option value={me}>Your team</option>}
            {[...byRoster.values()]
              .filter((t) => t.rosterId !== me)
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((t) => (
                <option key={t.rosterId} value={t.rosterId}>
                  {t.name}
                </option>
              ))}
          </select>
        </label>
      </div>

      {txs && byRoster.size > 0 &&
        (!grades ? (
          // Holds the leaderboard's place while grades load, so the list below doesn't jump
          <div className="skeleton mb-6 h-[23rem] md:h-[25.5rem]" aria-busy="true" aria-label="Grading moves" />
        ) : tab === "trades" ? (
          <TradeMarket txs={txs} grades={grades} byRoster={byRoster} me={me} />
        ) : (
          <WaiverWire txs={txs} grades={grades} byRoster={byRoster} me={me} />
        ))}

      {!txs || !byRoster.size ? (
        <Loading />
      ) : list.length === 0 ? (
        <Card className="p-8 text-center text-muted">
          {tab === "trades"
            ? who === "you"
              ? "You haven’t made a single trade this season. Bold strategy, standing perfectly still."
              : who
                ? `${who.replace(/^./, (c) => c.toUpperCase())} hasn’t made a trade this season.`
                : "No trades yet. Ten managers, zero courage."
            : who === "you"
              ? "No waiver or free-agent moves from you yet. Fully committed to this roster, apparently."
              : who
                ? `No waiver or free-agent moves from ${who} yet.`
                : "No waiver or free-agent moves yet."}
        </Card>
      ) : tab === "trades" ? (
        <div className="space-y-3">
          {list.map((t, i) => (
            <TradeCard key={t.transaction_id} t={t} byRoster={byRoster} players={players} me={me} delay={Math.min(i, 8) * 40} grade={grades?.trades.get(t.transaction_id)} name={name} />
          ))}
        </div>
      ) : (
        <Card className="divide-y divide-rule/70">
          {list.map((t) => (
            <MoveRow key={t.transaction_id} t={t} team={byRoster.get(t.roster_ids[0])} players={players} grade={grades?.pickups.get(t.transaction_id)} name={name} />
          ))}
        </Card>
      )}
    </>
  );
}

const TONE: Record<Tier["tone"], string> = {
  win: "bg-field-soft text-field",
  even: "bg-gold-soft text-gold-ink",
  loss: "bg-brick-soft text-brick",
};
const TONE_TEXT: Record<Tier["tone"], string> = { win: "text-field", even: "text-gold-ink", loss: "text-brick" };

function GradeBox({ tier, size = "lg" }: { tier: Tier; size?: "lg" | "sm" }) {
  const box = size === "lg" ? "h-12 w-12 text-2xl" : "h-9 w-9 text-lg";
  return (
    <span className={`inline-grid shrink-0 place-items-center rounded-xl font-display font-semibold ${box} ${TONE[tier.tone]}`} aria-label={`Grade ${tier.grade}`}>
      {tier.grade}
    </span>
  );
}

/** Rows a leaderboard shows on phones before "Show all"; wider screens fit every team in two columns. */
const PHONE_ROWS = 5;

/** A ranked list of teams with one stat each, for the summaries above each tab. */
function Leaderboard({ title, aside, rows, byRoster, me, summary, children }: {
  title: string;
  aside: string;
  summary: string;
  rows: { rid: number; value: ReactNode; note: string }[];
  byRoster: Map<number, Team>;
  me: number | null;
  children?: ReactNode; // the full method, folded away
}) {
  const [all, setAll] = useState(false);
  return (
    <Card className="mb-6 p-4 sm:p-5">
      <SectionTitle aside={aside}>{title}</SectionTitle>
      <ol className="grid grid-cols-1 gap-x-8 md:grid-cols-2 md:grid-flow-col [&>*]:min-w-0" style={{ gridTemplateRows: `repeat(${Math.ceil(rows.length / 2)}, auto)` }}>
        {rows.map((r, i) => {
          const team = byRoster.get(r.rid);
          return (
            <li
              key={r.rid}
              className={`items-center gap-3 border-b border-rule/70 py-2 text-sm ${i < PHONE_ROWS || all ? "flex" : "hidden md:flex"} ${r.rid === me ? "-mx-2 rounded-lg bg-gold-soft/60 px-2" : ""}`}
            >
              <span className="w-5 shrink-0 text-right font-semibold tabular-nums text-muted">{i + 1}</span>
              <Avatar src={team?.avatar ?? null} name={team?.name ?? "?"} size={24} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{team?.name}</span>
                <span className="block truncate text-xs text-muted">{r.note}</span>
              </span>
              <span className="shrink-0 font-display text-lg font-semibold tabular-nums">{r.value}</span>
            </li>
          );
        })}
      </ol>
      {rows.length > PHONE_ROWS && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="min-h-11 text-sm font-semibold text-ink underline underline-offset-4 md:hidden"
        >
          {all ? "Show top five" : `Show all ${rows.length} teams`}
        </button>
      )}
      <p className="mt-3 max-w-prose text-xs text-muted">{summary}</p>
      {children && (
        <details className="group mt-1 max-w-prose text-xs text-muted">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 font-semibold text-ink [&::-webkit-details-marker]:hidden">
            <span aria-hidden className="transition group-open:rotate-90">›</span>
            How grades work
          </summary>
          <p className="pb-1 text-pretty">{children}</p>
        </details>
      )}
    </Card>
  );
}

function TradeMarket({ txs, grades, byRoster, me }: { txs: Transaction[]; grades: Grades; byRoster: Map<number, Team>; me: number | null }) {
  const net = new Map([...byRoster.keys()].map((rid) => [rid, { pts: 0, n: 0, heists: 0 }]));
  for (const t of txs) {
    const g = grades.trades.get(t.transaction_id);
    if (!g) continue;
    for (const s of g.sides) {
      const row = net.get(s.rid);
      if (!row) continue;
      row.n++;
      if (g.key !== "early") row.pts += s.value - s.cost;
      if (s.tier && s.tier.grade.startsWith("A")) row.heists++;
    }
  }
  const rows = [...net]
    .filter(([, r]) => r.n)
    .sort((a, b) => b[1].pts - a[1].pts)
    .map(([rid, r]) => ({
      rid,
      value: <span className={r.pts >= 0 ? "text-field" : "text-brick"}>{fmtSigned(r.pts)}</span>,
      note: `${r.n} trade${r.n === 1 ? "" : "s"}${r.heists ? ` · ${r.heists} graded A or better` : ""}`,
    }));
  if (!rows.length) return null;
  return (
    <Leaderboard
      title="Trade market"
      aside="dynasty value gained from trades"
      rows={rows}
      byRoster={byRoster}
      me={me}
      summary="Graded on what each side got against what it gave: lineup points added now, plus what it should add over the next three seasons."
    >
      Now: lineup points each player added since the deal, meaning how much his team’s best lineup would have dropped
      without him that week (only while he’s on the team that got him). Ahead: what he should add over the next three seasons, from his points
      per game, age and NFL situation (team, injury, depth chart). Each team is judged on what it got versus what it gave, through its own eyes:
      contenders count this season more and later seasons less, weaker teams the reverse, so both sides can win. Picks already used count the player taken; future picks count what this year’s rookies from that round are worth, with rookies valued at least as solid starters for a
      1st (less for later rounds) until their own numbers say more. Grades move
      every week.
    </Leaderboard>
  );
}

function WaiverWire({ txs, grades, byRoster, me }: { txs: Transaction[]; grades: Grades; byRoster: Map<number, Team>; me: number | null }) {
  const tally = new Map<number, { pts: number; adds: number; faab: number; gems: number }>();
  for (const t of txs) {
    const g = grades.pickups.get(t.transaction_id);
    if (!g || !t.adds) continue;
    const row = tally.get(g.rid) ?? { pts: 0, adds: 0, faab: 0, gems: 0 };
    row.pts += g.started;
    row.adds += Object.keys(t.adds).length;
    if (t.type === "waiver") row.faab += t.settings?.waiver_bid ?? 0;
    if (g.tier?.grade.startsWith("A")) row.gems++;
    tally.set(g.rid, row);
  }
  const rows = [...tally]
    .sort((a, b) => b[1].pts - a[1].pts)
    .map(([rid, r]) => ({ rid, value: fmtPts(r.pts), note: `${r.adds} adds · $${r.faab} FAAB${r.gems ? ` · ${r.gems} gem${r.gems === 1 ? "" : "s"}` : ""}` }));
  if (!rows.length) return null;
  return (
    <Leaderboard
      title="Waiver wire"
      aside="lineup points from pickups"
      rows={rows}
      byRoster={byRoster}
      me={me}
      summary="A pickup is graded on the points it put in that team’s starting lineup. Never started but still on the roster is a stash; never started and already cut is churn."
    />
  );
}

function TradeCard({ t, byRoster, players, me, delay, grade, name }: {
  t: Transaction;
  byRoster: Map<number, Team>;
  players?: Players;
  me: number | null;
  delay: number;
  grade?: TradeGrade;
  name: (rid: number) => string;
}) {
  // Each side's assets, before grades load too (the same list with zero points from an empty ledger)
  const sides = t.roster_ids.map((rid) => {
    const graded = grade?.sides.find((s) => s.rid === rid);
    return { rid, graded, assets: (graded ?? gradeTrade(t, new Map()).sides.find((x) => x.rid === rid))?.assets ?? [] };
  });
  const assetName = (a: Asset) =>
    a.kind === "player" ? players?.[a.id]?.n ?? "a player" : a.kind === "pick" ? `${a.season} R${a.round}` : `$${a.amount} FAAB`;
  const gist = (assets: Asset[]) =>
    assets.length ? `${assets.slice(0, 2).map(assetName).join(", ")}${assets.length > 2 ? ` +${assets.length - 2}` : ""}` : "nothing";
  return (
    <div className="animate-rise" style={{ animationDelay: `${delay}ms` }}>
      {/* Collapsed to who got what and the grades; tap for every asset, its value and the verdict */}
      <details className="group overflow-hidden rounded-2xl border border-rule bg-card">
        <summary className="block cursor-pointer list-none px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
          <span className="flex items-center justify-between gap-2 text-xs text-muted">
            <span>
              <span className="smallcaps text-ink">Trade</span> · {date(t.created)} · Week {t.leg}
            </span>
            <span aria-hidden className="text-base leading-none transition group-open:rotate-90">›</span>
          </span>
          <span className="mt-2 block space-y-2">
            {sides.map(({ rid, graded, assets }) => {
              const team = byRoster.get(rid);
              return (
                <span key={rid} className={`flex items-center gap-2.5 ${rid === me ? "-mx-2 rounded-lg bg-gold-soft/60 px-2 py-1" : ""}`}>
                  <Avatar src={team?.avatar ?? null} name={team?.name ?? "?"} size={26} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold leading-tight">{team?.name}</span>
                    <span className="block truncate text-xs text-muted">gets {gist(assets)}</span>
                  </span>
                  {graded?.tier && <GradeBox tier={graded.tier} size="sm" />}
                </span>
              );
            })}
          </span>
          {grade && <span className="mt-2 block font-display text-sm italic leading-snug text-ink/80">{tradeLine(grade, t.transaction_id, name)}</span>}
        </summary>
        <div className={`grid grid-cols-1 divide-y divide-rule border-t border-rule sm:divide-x sm:divide-y-0 [&>*]:min-w-0 ${t.roster_ids.length > 2 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          {sides.map(({ rid, graded: side, assets }) => {
            const team = byRoster.get(rid);
            return (
              <div key={rid} className={`p-4 sm:p-5 ${rid === me ? "bg-gold-soft/50" : ""}`}>
                <Link href={`/team/${rid}`} className="flex min-h-11 min-w-0 items-center gap-2.5">
                  <Avatar src={team?.avatar ?? null} name={team?.name ?? "?"} size={30} />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold leading-tight">{team?.name}</span>
                    <span className="smallcaps text-muted">Receives</span>
                  </span>
                </Link>
                {side && (
                  <p className={`mt-1 text-sm font-semibold ${side.tier ? TONE_TEXT[side.tier.tone] : "text-muted"}`}>
                    {side.tier?.label ?? "Too early to tell"}
                    <span className="block font-normal text-muted">
                      Now +{fmtPts(side.pts)} · Next 3 seasons +{fmtPts(side.future)}
                      {side.z >= 0.5 ? " · judged as a contender" : side.z <= -0.5 ? " · judged as rebuilding" : ""}
                    </span>
                  </p>
                )}
                <ul className="mt-3 space-y-2">
                  {assets.map((a, i) => (
                    <AssetRow key={i} a={a} rid={rid} players={players} byRoster={byRoster} graded={!!side} />
                  ))}
                  {!assets.length && <li className="text-sm text-muted">Nothing. A charitable donation.</li>}
                </ul>
              </div>
            );
          })}
        </div>
      </details>
    </div>
  );
}

function AssetRow({ a, rid, players, byRoster, graded }: { a: Asset; rid: number; players?: Players; byRoster: Map<number, Team>; graded: boolean }) {
  const value = a.pts + a.future;
  const pts = graded && (
    <span className="ml-auto shrink-0 text-right text-sm font-semibold tabular-nums" title={`${fmtPts(a.pts)} lineup points added since, ${fmtPts(a.future)} projected ahead`}>
      {a.kind === "pick" && a.estimate ? `≈${fmtPts(value)}` : fmtPts(value)}
    </span>
  );
  if (a.kind === "player") {
    const p = players?.[a.id];
    const notes = [p?.t ?? "No team", p?.a && `age ${p.a}`, p?.i].filter(Boolean).join(" · ");
    return (
      <li className="flex items-center gap-2.5">
        <PosChip pos={p?.p ?? "?"} />
        <TeamLogo team={p?.t} />
        <span className="min-w-0">
          <span className="block truncate font-medium">{p?.n ?? "Unknown player"}</span>
          <span className="block truncate text-xs text-muted">{notes}</span>
        </span>
        {pts}
      </li>
    );
  }
  if (a.kind === "faab")
    return (
      <li className="flex items-center gap-2.5">
        <span className="inline-grid h-6 w-9 shrink-0 place-items-center rounded-[5px] bg-field-soft text-[11px] font-semibold text-field">$</span>
        <span className="font-medium">${a.amount} FAAB</span>
      </li>
    );
  const drafted = a.player ? players?.[a.player]?.n : undefined;
  return (
    <li className="flex items-center gap-2.5">
      <span className="inline-grid h-6 w-9 shrink-0 place-items-center rounded-[5px] border border-gold bg-gold-soft text-[11px] font-semibold text-gold-ink">PICK</span>
      <span className="min-w-0">
        <span className="block font-medium">
          {a.season} Round {a.round}
        </span>
        <span className="block truncate text-xs text-muted">
          {a.from === rid ? "own pick, reacquired" : `${byRoster.get(a.from)?.name}’s pick`}
          {drafted ? ` · became ${drafted}` : graded && a.estimate ? " · estimate" : ""}
        </span>
      </span>
      {pts}
    </li>
  );
}

function MoveRow({ t, team, players, grade, name }: { t: Transaction; team?: Team; players?: Players; grade?: Pickup; name: (rid: number) => string }) {
  const adds = Object.keys(t.adds ?? {});
  const drops = Object.keys(t.drops ?? {});
  const bid = t.settings?.waiver_bid;
  const tier = grade?.tier;
  return (
    <div className="flex gap-3 px-4 py-3 sm:px-5">
      <Avatar src={team?.avatar ?? null} name={team?.name ?? "?"} size={32} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          {team ? (
            <Link href={`/team/${team.rosterId}`} className="truncate text-sm font-semibold hover:underline">
              {team.name}
            </Link>
          ) : (
            <span className="truncate text-sm font-semibold">Unknown team</span>
          )}
          <span className="shrink-0 text-xs text-muted">{date(t.created)}</span>
        </div>
        <ul className="mt-1 space-y-0.5 text-sm">
          {adds.map((id) => (
            <li key={id} className="flex items-center gap-2">
              <span className="w-3 font-semibold text-field">+</span>
              <TeamLogo team={players?.[id]?.t} size={18} />
              <span className="truncate">{players?.[id]?.n ?? "Unknown player"}</span>
              <span className="text-xs text-muted">{players?.[id]?.p}</span>
            </li>
          ))}
          {drops.map((id) => (
            <li key={id} className="flex items-center gap-2 text-muted">
              <span className="w-3 font-semibold text-brick">−</span>
              <TeamLogo team={players?.[id]?.t} size={18} />
              <span className="truncate">{players?.[id]?.n ?? "Unknown player"}</span>
              <span className="text-xs">{players?.[id]?.p}</span>
            </li>
          ))}
        </ul>
        {tier && (
          <p className={`mt-1.5 text-xs font-semibold ${TONE_TEXT[tier.tone]}`}>
            {tier.label}
            {grade.starts > 0 && (
              <span className="font-normal text-muted">
                {" "}· {fmtPts(grade.started)} lineup pts in {grade.starts} start{grade.starts === 1 ? "" : "s"}
              </span>
            )}
          </p>
        )}
        {grade?.regrets.map((r) => (
          <p key={r.id} className="mt-1 text-xs text-brick">
            Dropped {players?.[r.id]?.n ?? "a player"}, who’s scored {fmtPts(r.pts)} since, now for {name(r.rid)}.
          </p>
        ))}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1 self-center text-right">
        {tier?.grade && <GradeBox tier={tier} size="sm" />}
        <span className="smallcaps block text-muted">{t.type === "waiver" ? "Waiver" : t.type === "free_agent" ? "Free agent" : "Commish"}</span>
        {bid != null && t.type === "waiver" && <span className="font-display text-lg font-semibold leading-none">${bid}</span>}
      </div>
    </div>
  );
}
