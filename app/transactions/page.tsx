"use client";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { useIdentity } from "@/components/identity";
import { Avatar, Card, ErrorCard, Loading, PageHeader, PosChip, SectionTitle, Segmented } from "@/components/ui";
import { LEAGUE_ID } from "@/lib/config";
import { fmtPts, fmtSigned, inSentence, useHistory, useTeams, type Team } from "@/lib/league";
import { gradePickup, gradeTrade, ledger, pickValues, tradeLine, type Asset, type Tier, type TradeGrade } from "@/lib/moves";
import { useDraft, usePlayers, useTransactions, type Players, type Transaction } from "@/lib/sleeper";

const date = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

type Pickup = ReturnType<typeof gradePickup>;

/** Grades for every move this season, once the season's matchups (and its rookie draft, for pick values) are in. */
function useGrades(txs?: Transaction[]) {
  const { seasons } = useHistory();
  const { byRoster } = useTeams();
  const draftQ = useDraft(LEAGUE_ID);
  const draftReady = draftQ.data !== undefined || !!draftQ.error;
  return useMemo(() => {
    const season = seasons?.find((s) => s.leagueId === LEAGUE_ID);
    if (!txs || !season || !draftReady || !byRoster.size) return undefined;
    const led = ledger(season.weeks);
    const d = draftQ.data;
    const draft =
      d?.draft.status === "complete"
        ? { season: d.draft.season, picks: d.picks, slotToRoster: d.draft.slot_to_roster_id, values: pickValues(d.picks, led, byRoster.size) }
        : undefined;
    const rosters = new Map([...byRoster].map(([rid, t]) => [rid, t.roster.players ?? []]));
    const trades = new Map<string, TradeGrade>();
    const pickups = new Map<string, Pickup>();
    for (const t of txs)
      if (t.type === "trade") trades.set(t.transaction_id, gradeTrade(t, led, draft));
      else pickups.set(t.transaction_id, gradePickup(t, led, season.lastWeek, rosters));
    return { trades, pickups, draftPlayers: new Map(d?.picks.map((p) => [p.player_id, p.metadata]) ?? []) };
  }, [txs, seasons, draftQ.data, draftReady, byRoster]);
}
type Grades = NonNullable<ReturnType<typeof useGrades>>;

export default function Transactions() {
  const { me } = useIdentity();
  const { byRoster, error: teamErr } = useTeams();
  const { data: players } = usePlayers();
  const { data: txs, error } = useTransactions();
  const grades = useGrades(txs);
  const [tab, setTab] = useState<"trades" | "moves">("trades");
  const [onlyMine, setOnlyMine] = useState(false);

  if (error || teamErr) return <ErrorCard error={error || teamErr} />;

  const filtered = (txs ?? []).filter((t) => !onlyMine || (me != null && t.roster_ids.includes(me)));
  const trades = filtered.filter((t) => t.type === "trade");
  const moves = filtered.filter((t) => t.type !== "trade");
  const list = tab === "trades" ? trades : moves;
  const name = (rid: number) => inSentence(byRoster.get(rid)?.name ?? "Somebody");

  return (
    <>
      <PageHeader title="Moves">
        Every trade, waiver claim and free-agent pickup this season, graded on the points that actually showed up. Receipts, basically.
      </PageHeader>

      <div className="sticky top-0 z-10 -mx-4 mb-5 flex flex-wrap items-center gap-2 bg-paper/90 px-4 py-2 backdrop-blur sm:static sm:mx-0 sm:bg-transparent sm:px-0 sm:backdrop-blur-none">
        <Segmented label="Show" value={tab} onChange={setTab} options={[["trades", `Trades · ${trades.length}`], ["moves", `Waivers & FA · ${moves.length}`]] as const} />
        {me != null && (
          <label className="ml-auto flex min-h-11 cursor-pointer items-center gap-2 text-sm text-muted">
            <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} className="h-4 w-4 accent-brick" />
            Only my team
          </label>
        )}
      </div>

      {txs && grades && byRoster.size > 0 && (
        tab === "trades" ? <TradeMarket txs={txs} grades={grades} byRoster={byRoster} me={me} /> : <WaiverWire txs={txs} grades={grades} byRoster={byRoster} me={me} />
      )}

      {!txs || !byRoster.size ? (
        <Loading />
      ) : list.length === 0 ? (
        <Card className="p-8 text-center text-muted">
          {tab === "trades"
            ? onlyMine
              ? "You haven’t made a single trade this season. Bold strategy, standing perfectly still."
              : "No trades yet. Ten managers, zero courage."
            : onlyMine
              ? "No waiver or free-agent moves from you yet. Fully committed to this roster, apparently."
              : "No waiver or free-agent moves yet."}
        </Card>
      ) : tab === "trades" ? (
        <div className="space-y-4">
          {list.map((t, i) => (
            <TradeCard key={t.transaction_id} t={t} byRoster={byRoster} players={players} me={me} delay={Math.min(i, 8) * 40} grade={grades?.trades.get(t.transaction_id)} grades={grades} name={name} />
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

/** Decorative emoji with its own gap (some fonts render it with no side bearing). */
const Emoji = ({ children }: { children: ReactNode }) => (
  <span aria-hidden className="mr-1.5 inline-block not-italic">
    {children}
  </span>
);

function GradeBox({ tier, size = "lg" }: { tier: Tier; size?: "lg" | "sm" }) {
  const box = size === "lg" ? "h-12 w-12 text-2xl" : "h-9 w-9 text-lg";
  return (
    <span className={`inline-grid shrink-0 place-items-center rounded-xl font-display font-bold ${box} ${TONE[tier.tone]}`} aria-label={tier.grade ? `Grade ${tier.grade}` : tier.label}>
      {tier.grade || tier.emoji}
    </span>
  );
}

/** A ranked list of teams with one stat each, for the summaries above each tab. */
function Leaderboard({ title, aside, rows, byRoster, me, children }: {
  title: string;
  aside: string;
  rows: { rid: number; value: ReactNode; note: string }[];
  byRoster: Map<number, Team>;
  me: number | null;
  children: ReactNode;
}) {
  return (
    <Card className="mb-6 p-4 sm:p-5">
      <SectionTitle aside={aside}>{title}</SectionTitle>
      <ol className="grid grid-cols-1 gap-x-8 md:grid-cols-2 md:grid-flow-col [&>*]:min-w-0" style={{ gridTemplateRows: `repeat(${Math.ceil(rows.length / 2)}, auto)` }}>
        {rows.map((r, i) => {
          const team = byRoster.get(r.rid);
          return (
            <li key={r.rid} className={`flex items-center gap-3 border-b border-rule/70 py-2 text-sm ${r.rid === me ? "-mx-2 rounded-lg bg-gold-soft/60 px-2" : ""}`}>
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
      <p className="mt-3 max-w-prose text-xs text-muted">{children}</p>
    </Card>
  );
}

function TradeMarket({ txs, grades, byRoster, me }: { txs: Transaction[]; grades: Grades; byRoster: Map<number, Team>; me: number | null }) {
  const net = new Map([...byRoster.keys()].map((rid) => [rid, { pts: 0, n: 0, heists: 0 }]));
  for (const t of txs) {
    const g = grades.trades.get(t.transaction_id);
    if (!g) continue;
    const avg = g.sides.reduce((s, x) => s + x.pts, 0) / g.sides.length;
    for (const s of g.sides) {
      const row = net.get(s.rid);
      if (!row) continue;
      row.n++;
      if (g.key !== "early") row.pts += s.pts - avg;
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
    <Leaderboard title="Trade market" aside="net points from trades" rows={rows} byRoster={byRoster} me={me}>
      Graded on fantasy points scored since each deal, counted only while the player is on the team that got him. Picks already used count the
      player taken; future picks count what this year’s rookies from that round have scored. Grades move every week.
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
    <Leaderboard title="Waiver wire" aside="lineup points from pickups" rows={rows} byRoster={byRoster} me={me}>
      A pickup is graded on the points it put in that team’s starting lineup. Never started but still on the roster is a stash; never started and
      already cut is churn.
    </Leaderboard>
  );
}

function TradeCard({ t, byRoster, players, me, delay, grade, grades, name }: {
  t: Transaction;
  byRoster: Map<number, Team>;
  players?: Players;
  me: number | null;
  delay: number;
  grade?: TradeGrade;
  grades?: Grades;
  name: (rid: number) => string;
}) {
  const lineEmoji = grade && (grade.key === "early" ? "⏳" : grade.winner?.tier?.emoji ?? "🤝");
  return (
    <div className="animate-rise" style={{ animationDelay: `${delay}ms` }}>
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-rule bg-paper/60 px-4 py-2 sm:px-5">
          <span className="smallcaps text-brick">Trade</span>
          <span className="text-xs text-muted">{date(t.created)} · Week {t.leg}</span>
        </div>
        <div className={`grid grid-cols-1 divide-y divide-rule sm:divide-x sm:divide-y-0 [&>*]:min-w-0 ${t.roster_ids.length > 2 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          {t.roster_ids.map((rid) => {
            const team = byRoster.get(rid);
            const side = grade?.sides.find((s) => s.rid === rid);
            const assets = side?.assets ?? ungraded(t, rid);
            return (
              <div key={rid} className={`p-4 sm:p-5 ${rid === me ? "bg-gold-soft/50" : ""}`}>
                <div className="flex items-center gap-2.5">
                  <Link href={`/team/${rid}`} className="flex min-w-0 flex-1 items-center gap-2.5">
                    <Avatar src={team?.avatar ?? null} name={team?.name ?? "?"} size={30} />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold leading-tight">{team?.name}</span>
                      <span className="smallcaps text-muted">receives</span>
                    </span>
                  </Link>
                  {side?.tier && <GradeBox tier={side.tier} />}
                </div>
                {side && (
                  <p className={`mt-2 text-sm font-semibold ${side.tier ? TONE_TEXT[side.tier.tone] : "text-muted"}`}>
                    <Emoji>{side.tier?.emoji ?? "⏳"}</Emoji>
                    {side.tier?.label ?? "Too early to tell"}
                    <span className="font-normal text-muted"> · {fmtPts(side.pts)} pts since</span>
                  </p>
                )}
                <ul className="mt-3 space-y-2">
                  {assets.map((a, i) => (
                    <AssetRow key={i} a={a} rid={rid} players={players} byRoster={byRoster} grades={grades} graded={!!side} />
                  ))}
                  {!assets.length && <li className="text-sm text-muted italic">Nothing. A charitable donation.</li>}
                </ul>
              </div>
            );
          })}
        </div>
        {grade && (
          <p className="border-t border-rule bg-paper/60 px-4 py-3 font-display text-base italic leading-snug sm:px-5">
            <Emoji>{lineEmoji}</Emoji>
            {tradeLine(grade, t.transaction_id, name)}
          </p>
        )}
      </Card>
    </div>
  );
}

/** Assets without points, for showing a trade before the season's matchups have loaded. */
function ungraded(t: Transaction, rid: number): Asset[] {
  return [
    ...Object.entries(t.adds ?? {}).filter(([, r]) => r === rid).map(([id]) => ({ kind: "player" as const, id, pts: 0, starts: 0 })),
    ...t.draft_picks
      .filter((p) => p.owner_id === rid)
      .sort((a, b) => a.season.localeCompare(b.season) || a.round - b.round)
      .map((p) => ({ kind: "pick" as const, season: p.season, round: p.round, from: p.roster_id, pts: 0, estimate: true })),
    ...(t.waiver_budget.some((w) => w.receiver === rid)
      ? [{ kind: "faab" as const, amount: t.waiver_budget.filter((w) => w.receiver === rid).reduce((s, w) => s + w.amount, 0), pts: 0 as const }]
      : []),
  ];
}

function AssetRow({ a, rid, players, byRoster, grades, graded }: { a: Asset; rid: number; players?: Players; byRoster: Map<number, Team>; grades?: Grades; graded: boolean }) {
  const pts = graded && <span className="ml-auto shrink-0 text-sm font-semibold tabular-nums">{a.kind === "pick" && a.estimate ? `≈${fmtPts(a.pts)}` : fmtPts(a.pts)}</span>;
  if (a.kind === "player")
    return (
      <li className="flex items-center gap-2.5">
        <PosChip pos={players?.[a.id]?.p ?? "?"} />
        <span className="min-w-0 truncate font-medium">{players?.[a.id]?.n ?? "Unknown player"}</span>
        <span className="shrink-0 text-xs text-muted">{players?.[a.id]?.t ?? ""}</span>
        {pts}
      </li>
    );
  if (a.kind === "faab")
    return (
      <li className="flex items-center gap-2.5">
        <span className="inline-grid h-6 w-9 shrink-0 place-items-center rounded-[5px] bg-field-soft text-[11px] font-bold text-field">$</span>
        <span className="font-medium">${a.amount} FAAB</span>
      </li>
    );
  const drafted = a.player ? players?.[a.player]?.n ?? grades?.draftPlayers.get(a.player)?.last_name : undefined;
  return (
    <li className="flex items-center gap-2.5">
      <span className="inline-grid h-6 w-9 shrink-0 place-items-center rounded-[5px] border border-gold bg-gold-soft text-[11px] font-bold text-gold-ink">PICK</span>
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
              <span className="w-3 font-bold text-field">+</span>
              <span className="truncate">{players?.[id]?.n ?? "Unknown player"}</span>
              <span className="text-xs text-muted">{players?.[id]?.p}</span>
            </li>
          ))}
          {drops.map((id) => (
            <li key={id} className="flex items-center gap-2 text-muted">
              <span className="w-3 font-bold text-brick">−</span>
              <span className="truncate">{players?.[id]?.n ?? "Unknown player"}</span>
              <span className="text-xs">{players?.[id]?.p}</span>
            </li>
          ))}
        </ul>
        {tier && (
          <p className={`mt-1.5 text-xs font-semibold ${TONE_TEXT[tier.tone]}`}>
            <Emoji>{tier.emoji}</Emoji>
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
            <Emoji>😬</Emoji>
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
