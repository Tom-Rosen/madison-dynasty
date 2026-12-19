"use client";
import Link from "next/link";
import { useState } from "react";
import { useIdentity } from "@/components/identity";
import { Avatar, Card, ErrorCard, Loading, PageHeader, PosChip } from "@/components/ui";
import { useTeams, type Team } from "@/lib/league";
import { usePlayers, useTransactions, type Players, type Transaction } from "@/lib/sleeper";

const date = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default function Transactions() {
  const { me } = useIdentity();
  const { byRoster, error: teamErr } = useTeams();
  const { data: players } = usePlayers();
  const { data: txs, error } = useTransactions();
  const [tab, setTab] = useState<"trades" | "moves">("trades");
  const [onlyMine, setOnlyMine] = useState(false);

  if (error || teamErr) return <ErrorCard error={error || teamErr} />;

  const filtered = (txs ?? []).filter((t) => !onlyMine || (me != null && t.roster_ids.includes(me)));
  const trades = filtered.filter((t) => t.type === "trade");
  const moves = filtered.filter((t) => t.type !== "trade");
  const list = tab === "trades" ? trades : moves;

  return (
    <>
      <PageHeader title="Moves">
        Every trade, waiver claim and free-agent pickup this season. Receipts, basically.
      </PageHeader>

      <div className="sticky top-0 z-10 -mx-4 mb-5 flex flex-wrap items-center gap-2 bg-paper/90 px-4 py-2 backdrop-blur sm:static sm:mx-0 sm:bg-transparent sm:px-0 sm:backdrop-blur-none">
        <div className="inline-flex rounded-full border border-rule bg-card p-1" aria-label="Show">
          {([["trades", `Trades · ${trades.length}`], ["moves", `Waivers & FA · ${moves.length}`]] as const).map(([k, label]) => (
            <button
              key={k}
              aria-pressed={tab === k}
              onClick={() => setTab(k)}
              className={`min-h-11 rounded-full px-4 text-sm font-semibold transition ${tab === k ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {me != null && (
          <label className="ml-auto flex min-h-11 cursor-pointer items-center gap-2 text-sm text-muted">
            <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} className="h-4 w-4 accent-brick" />
            Only my team
          </label>
        )}
      </div>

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
            <TradeCard key={t.transaction_id} t={t} byRoster={byRoster} players={players} me={me} delay={Math.min(i, 8) * 40} />
          ))}
        </div>
      ) : (
        <Card className="divide-y divide-rule/70">
          {list.map((t) => (
            <MoveRow key={t.transaction_id} t={t} team={byRoster.get(t.roster_ids[0])} players={players} />
          ))}
        </Card>
      )}
    </>
  );
}

function TradeCard({ t, byRoster, players, me, delay }: { t: Transaction; byRoster: Map<number, Team>; players?: Players; me: number | null; delay: number }) {
  return (
    <div className="animate-rise" style={{ animationDelay: `${delay}ms` }}>
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-rule bg-paper/60 px-4 py-2 sm:px-5">
        <span className="smallcaps text-brick">Trade</span>
        <span className="text-xs text-muted">{date(t.created)} · Week {t.leg}</span>
      </div>
      <div className={`grid divide-y divide-rule sm:divide-x sm:divide-y-0 ${t.roster_ids.length > 2 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        {t.roster_ids.map((rid) => {
          const team = byRoster.get(rid);
          const gets = Object.entries(t.adds ?? {}).filter(([, r]) => r === rid).map(([id]) => id);
          const picks = t.draft_picks.filter((p) => p.owner_id === rid).sort((a, b) => a.season.localeCompare(b.season) || a.round - b.round);
          const faab = t.waiver_budget.filter((w) => w.receiver === rid).reduce((s, w) => s + w.amount, 0);
          return (
            <div key={rid} className={`p-4 sm:p-5 ${rid === me ? "bg-gold-soft/50" : ""}`}>
              <Link href={`/team/${rid}`} className="flex items-center gap-2.5">
                <Avatar src={team?.avatar ?? null} name={team?.name ?? "?"} size={30} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold leading-tight">{team?.name}</span>
                  <span className="smallcaps text-muted">receives</span>
                </span>
              </Link>
              <ul className="mt-3 space-y-2">
                {gets.map((id) => (
                  <li key={id} className="flex items-center gap-2.5">
                    <PosChip pos={players?.[id]?.p ?? "?"} />
                    <span className="truncate font-medium">{players?.[id]?.n ?? "Unknown player"}</span>
                    <span className="ml-auto shrink-0 text-xs text-muted">{players?.[id]?.t ?? ""}</span>
                  </li>
                ))}
                {picks.map((p) => (
                  <li key={`${p.season}-${p.round}-${p.roster_id}`} className="flex items-center gap-2.5">
                    <span className="inline-grid h-6 w-9 shrink-0 place-items-center rounded-[5px] border border-gold bg-gold-soft text-[11px] font-bold text-gold-ink">PICK</span>
                    <span className="font-medium">
                      {p.season} Round {p.round}
                    </span>
                    <span className="ml-auto truncate text-xs text-muted">
                      {p.roster_id === rid ? "own pick, reacquired" : `${byRoster.get(p.roster_id)?.name}’s pick`}
                    </span>
                  </li>
                ))}
                {faab > 0 && (
                  <li className="flex items-center gap-2.5">
                    <span className="inline-grid h-6 w-9 shrink-0 place-items-center rounded-[5px] bg-field-soft text-[11px] font-bold text-field">$</span>
                    <span className="font-medium">${faab} FAAB</span>
                  </li>
                )}
                {!gets.length && !picks.length && !faab && <li className="text-sm text-muted italic">Nothing. A charitable donation.</li>}
              </ul>
            </div>
          );
        })}
      </div>
    </Card>
    </div>
  );
}

function MoveRow({ t, team, players }: { t: Transaction; team?: Team; players?: Players }) {
  const adds = Object.keys(t.adds ?? {});
  const drops = Object.keys(t.drops ?? {});
  const bid = t.settings?.waiver_bid;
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
      </div>
      <div className="shrink-0 self-center text-right">
        <span className="smallcaps block text-muted">{t.type === "waiver" ? "Waiver" : t.type === "free_agent" ? "Free agent" : "Commish"}</span>
        {bid != null && t.type === "waiver" && <span className="font-display text-lg font-semibold">${bid}</span>}
      </div>
    </div>
  );
}
