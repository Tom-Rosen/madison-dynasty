"use client";
import { useIdentity } from "@/components/identity";
import { Card, ErrorCard, Loading, ManagerTag, PosChip } from "@/components/ui";
import { inSentence, useHistory, useTeams } from "@/lib/league";
import { useDraft, type DraftPick, type Players } from "@/lib/sleeper";
import type { SeasonInput } from "@/lib/stats";
import { pickLabel } from "@/lib/format";

const PREVIEW = 8; // picks shown per team before "show all" on long startup drafts

/** Every team's haul from one season's draft, teams ordered by their first pick. */
export function DraftBoard({ season, players }: { season: SeasonInput; players: Players }) {
  const { data, error, isLoading } = useDraft(season.leagueId);
  const { who } = useHistory();
  const { byRoster } = useTeams();
  const { me } = useIdentity();
  if (error) return <ErrorCard error={error} />;
  if (isLoading) return <Loading rows={4} />;
  if (!data || !data.picks.length) return <Card className="p-6 text-muted">No draft on Sleeper for {season.season}.</Card>;

  const { draft, picks } = data;
  const perRound = picks.filter((p) => p.round === 1).length || season.owner.size;
  const myOwner = me ? byRoster.get(me)?.roster.owner_id : undefined;
  const byTeam = new Map<number, DraftPick[]>();
  for (const p of [...picks].sort((a, b) => a.pick_no - b.pick_no)) byTeam.set(p.roster_id, [...(byTeam.get(p.roster_id) ?? []), p]);
  const teams = [...byTeam].sort((a, b) => a[1][0].pick_no - b[1][0].pick_no);
  const label = (p: DraftPick) => pickLabel(p.round, p.pick_no, perRound);
  const via = (p: DraftPick) => {
    const original = draft.slot_to_roster_id?.[String(p.draft_slot)];
    return original && original !== p.roster_id ? who(season.owner.get(original) ?? "").name : undefined;
  };

  const row = (p: DraftPick) => {
    const name = `${p.metadata.first_name ?? ""} ${p.metadata.last_name ?? ""}`.trim() || players[p.player_id]?.n || "Unknown player";
    const from = via(p);
    return (
      <li key={p.pick_no} className="flex items-center gap-3 py-2">
        <span className="w-10 shrink-0 font-semibold tabular-nums text-muted">{label(p)}</span>
        <PosChip pos={p.metadata.position || players[p.player_id]?.p || "?"} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{name}</div>
          {from && <div className="truncate text-xs text-gold-ink">via {inSentence(from)}</div>}
        </div>
        <span className="shrink-0 text-xs text-muted">{p.metadata.team || "FA"}</span>
      </li>
    );
  };

  return (
    <section>
      <p className="mb-4 text-sm text-muted">
        {draft.settings.rounds}-round {draft.type} draft, {picks.length} picks. Teams are in the order they first picked
        {draft.slot_to_roster_id ? "; “via” marks a pick that started out as someone else’s." : "."}
      </p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 [&>*]:min-w-0">
        {teams.map(([rid, list]) => {
          const owner = season.owner.get(rid) ?? "";
          const shown = list.slice(0, PREVIEW);
          const rest = list.slice(PREVIEW);
          return (
            <Card key={rid} className={`p-4 sm:p-5 ${myOwner && owner === myOwner ? "ring-2 ring-gold" : ""}`}>
              <div className="flex items-center justify-between gap-3 border-b border-ink/80 pb-2">
                <ManagerTag m={who(owner)} size={28} className="font-display text-lg italic" />
                <span className="shrink-0 text-xs text-muted">
                  {list.length} {list.length === 1 ? "pick" : "picks"}
                </span>
              </div>
              <ol className="divide-y divide-rule text-sm">{shown.map(row)}</ol>
              {rest.length > 0 && (
                <details className="group">
                  <summary className="flex min-h-11 cursor-pointer items-center gap-1 text-sm font-semibold">
                    <span aria-hidden className="transition group-open:rotate-90">›</span> Show the other {rest.length}
                  </summary>
                  <ol className="divide-y divide-rule text-sm">{rest.map(row)}</ol>
                </details>
              )}
            </Card>
          );
        })}
      </div>
    </section>
  );
}
