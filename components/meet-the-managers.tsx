"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { LEAGUE_ID } from "@/lib/config";
import { pickLabel, wl } from "@/lib/format";
import { fmtPts, fmtSigned, inSentence, ordinal, teamName, useGrades, useHistory, usePickTable, useTeams, type Team } from "@/lib/league";
import { autoBrief, BLOWOUT, CLOSE, longestHeld, managerProfile, tradeSummary } from "@/lib/manager-profile";
import { MANAGERS, managerFor, type ManagerInfo } from "@/lib/managers";
import { gradeRookies, type Asset } from "@/lib/moves";
import { useDraft, useSeasons, useTransactions, type Players } from "@/lib/sleeper";
import type { SeasonInput } from "@/lib/stats";
import { BowlLogo } from "./badger-bowl";
import { HometownMap } from "./hometown-map";
import { Avatar, PosChip, SectionTitle, TeamLogo } from "./ui";

export const managerAnchor = (username: string) => `manager-${username.toLowerCase()}`;

/** A map of every manager's hometown; tap a dot to open their file. Opens from a #manager-<username> link too. */
export function MeetTheManagers({ teams, me }: { teams: Team[]; me?: number | null }) {
  const [open, setOpen] = useState<string>();
  const teamOf = (m: ManagerInfo) => teams.find((t) => t.owner.toLowerCase() === m.username.toLowerCase());

  useEffect(() => {
    const fromHash = () => {
      const m = MANAGERS.find((x) => `#${managerAnchor(x.username)}` === location.hash.toLowerCase());
      if (!m) return;
      setOpen(m.username);
      requestAnimationFrame(() => document.getElementById("manager-file")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  const current = MANAGERS.find((m) => m.username === open);
  const team = current && teamOf(current);
  return (
    <section className="mt-14" aria-labelledby="meet-heading">
      <SectionTitle aside={`${MANAGERS.length} managers, one file each`}>
        <span id="meet-heading">Meet the Managers</span>
      </SectionTitle>
      <HometownMap
        managers={MANAGERS.filter((m) => m.hometown)}
        teamOf={teamOf}
        open={open}
        me={me}
        onPick={(u) => setOpen(open === u ? undefined : u)}
      />
      {/* managers without a hometown yet keep a chip */}
      <ul className="-mx-4 mt-3 flex snap-x gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        {MANAGERS.filter((m) => !m.hometown).map((m) => {
          const t = teamOf(m);
          const on = open === m.username;
          return (
            <li key={m.username} className="snap-start">
              <button
                type="button"
                aria-pressed={on}
                aria-controls="manager-file"
                onClick={() => setOpen(on ? undefined : m.username)}
                className={`flex w-20 flex-col items-center gap-1.5 rounded-2xl border px-1 py-2.5 transition ${
                  on ? "border-ink bg-ink text-paper" : `bg-card hover:border-gold ${t?.rosterId === me ? "border-gold" : "border-rule"}`
                }`}
              >
                <Avatar src={t?.avatar ?? null} name={m.name} size={48} className={on ? "ring-2 ring-gold" : ""} />
                <span className="text-sm font-semibold leading-none">{m.name}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div id="manager-file" className="scroll-mt-6">
        {current && team?.roster.owner_id ? (
          <ManagerDossier key={current.username} info={current} team={team} owner={team.roster.owner_id} />
        ) : (
          <p className="mt-4 text-sm text-muted">Pick a manager to open their file: the hardware, the numbers, how they build, and the brief.</p>
        )}
      </div>
    </section>
  );
}

function ManagerDossier({ info, team, owner }: { info: ManagerInfo; team: Team; owner: string }) {
  const { seasons, players, who } = useHistory();
  const raw = useSeasons();
  if (!seasons || !players) return <div className="skeleton mt-4 h-96" aria-busy="true" aria-label="Loading manager file" />;
  const p = managerProfile(seasons, owner, players);
  const c = p.career;
  const chrono = [...seasons].sort((a, b) => Number(a.season) - Number(b.season));
  const bowlNo = (season: string) => chrono.findIndex((s) => s.season === season) + 1;
  const nameIn = (season: string) => {
    const u = raw.data?.find((d) => d.league.season === season)?.users.find((x) => x.user_id === owner);
    return u ? teamName(u) : team.name;
  };
  const pname = (id: string) => players[id]?.n ?? "Unknown player";
  // Rivals by first name, like the manager this file is about; the team name for anyone not in the manager list
  const rival = (o: string) => {
    const u = raw.data?.flatMap((d) => d.users).find((x) => x.user_id === o);
    return (u && managerFor(u.display_name)?.name) ?? inSentence(who(o).name);
  };
  // ", vs Egbukake": the team they play as, unless it's just "Team Kyle" again
  const asTeam = (o: string) => {
    const t = who(o).name;
    return t === `Team ${rival(o)}` || t === rival(o) ? "" : `, vs ${inSentence(t)}`;
  };
  const place = (n: number, teams: number) => (n === 1 ? "Champion" : n === 2 ? "Runner-up" : n === 3 ? "Third" : n === teams ? "Last" : ordinal(n));

  return (
    <article className="animate-rise mt-4 overflow-hidden rounded-2xl border border-rule bg-card shadow-[0_1px_0_rgba(23,21,15,0.04),0_8px_24px_-16px_rgba(23,21,15,0.25)]">
      {/* Header: who they are and the trophy case */}
      <header className="flex flex-col gap-5 border-b border-rule p-4 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-4">
          <Avatar src={team.avatar} name={info.name} size={88} className="shrink-0 ring-2 ring-gold ring-offset-2 ring-offset-card" />
          <div className="min-w-0">
            <h3 className="font-display text-4xl font-semibold leading-none tracking-tight sm:text-5xl">{info.name}</h3>
            {info.nickname && <p className="mt-1 font-display text-lg italic text-gold-ink">“{info.nickname}”</p>}
            <p className="mt-1 text-sm text-muted">
              {info.title && <span className="smallcaps mr-1.5 text-brick">{info.title}</span>}
              {inSentence(team.name)} · @{team.owner}
            </p>
            {p.podiums.some((y) => y.place !== 1) && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {p.podiums
                  .filter((y) => y.place !== 1)
                  .map((y) => (
                    <span key={y.season} className="rounded border border-rule bg-paper px-1.5 py-0.5 text-xs">
                      {y.season} {place(y.place!, y.teams)}
                    </span>
                  ))}
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {c.titles.map((s) => (
            <figure key={s} className="text-center">
              <BowlLogo n={bowlNo(s)} season={s} size={84} />
              <figcaption className="smallcaps mt-1 text-gold-ink">Champion</figcaption>
            </figure>
          ))}
          {c.lasts.map((s) => (
            <figure key={s} className="flex h-[84px] w-[84px] flex-col items-center justify-center rounded-full border-2 border-brick bg-brick-soft text-center leading-tight">
              <span className="font-display text-xl font-semibold text-brick">{s}</span>
              <figcaption className="smallcaps text-brick">Last place</figcaption>
            </figure>
          ))}
          {!c.titles.length && !c.lasts.length && <p className="text-sm text-muted">The trophy case is empty. For now.</p>}
        </div>
      </header>

      {/* The brief */}
      <div className="border-b border-rule bg-gold-soft/50 p-4 sm:p-6">
        <p className="max-w-prose font-display text-lg leading-relaxed">{info.bio ?? autoBrief(p, info.name, rival, owner)}</p>
        {!info.bio && <p className="mt-2 text-xs text-muted">Written from the numbers until {info.name} gets a real scouting report.</p>}
      </div>

      <div className="space-y-8 p-4 sm:p-6">
        {/* Four numbers up front; the rest fold away so nothing buries the bragging rights */}
        <Block title="By the numbers" aside={`${c.years.length} ${c.years.length === 1 ? "season" : "seasons"} on Sleeper, ${p.games} games`}>
          <Tiles>
            <Tile label="Win %" value={`${(p.winPct * 100).toFixed(1)}%`} note={`${c.reg.w}–${c.reg.l}${c.reg.t ? `–${c.reg.t}` : ""} in the regular season`} />
            <Tile label="Points a week" value={fmtPts(c.ppg)} note={`${ordinal(p.ppgRank)} of ${p.managers} managers`} />
            <Tile label="Playoff record" value={p.playoffs.w + p.playoffs.l ? `${p.playoffs.w}–${p.playoffs.l}` : "–"} note={`${p.podiums.length} podium ${p.podiums.length === 1 ? "finish" : "finishes"}`} />
            <Tile
              label="Schedule luck"
              value={`${p.luck >= 0 ? "+" : "−"}${Math.abs(p.luck).toFixed(1)} wins`}
              note={p.luck >= 0 ? "more wins than the points earned" : "fewer wins than the points earned"}
            />
          </Tiles>
          <details className="group mt-3">
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-semibold [&::-webkit-details-marker]:hidden">
              <span aria-hidden className="transition group-open:rotate-90">›</span>
              <span className="group-open:hidden">All the numbers: best weeks, close games, streaks and rivals</span>
              <span className="hidden group-open:inline">Fewer numbers</span>
            </summary>
            <div className="mt-2 space-y-3">
              <Tiles>
            {c.best && <Tile label="Best week" value={fmtPts(c.best.me.pts)} note={`${c.best.g.season} · week ${c.best.g.week}`} tone="text-gold-ink" />}
            {c.worst && <Tile label="Worst week" value={fmtPts(c.worst.me.pts)} note={`${c.worst.g.season} · week ${c.worst.g.week}`} tone="text-brick" />}
            <Tile label="Week to week" value={`±${fmtPts(c.swing)}`} note="how much the score swings" />
            {c.worst && <Tile label="Worst week" value={fmtPts(c.worst.me.pts)} note={`${c.worst.g.season} · week ${c.worst.g.week}`} tone="text-brick" />}
            <Tile label="Week to week" value={`±${fmtPts(c.swing)}`} note="how much the score swings" />
            <Tile label="Week to week" value={`±${fmtPts(c.swing)}`} note="how much the score swings" />
            <Tile label="One-score games" value={wl(p.close)} note={`decided by under ${CLOSE}`} />
            <Tile label="Blowouts" value={wl(p.blowouts)} note={`decided by ${BLOWOUT} or more`} />
            <Tile
              label="In the playoffs"
              value={p.playoffs.w + p.playoffs.l ? `${p.playoffs.ppg >= p.playoffs.regPpg ? "+" : "−"}${fmtPts(Math.abs(p.playoffs.ppg - p.playoffs.regPpg))}` : "–"}
              note={p.playoffs.w + p.playoffs.l ? `${fmtPts(p.playoffs.ppg)} a week vs ${fmtPts(p.playoffs.regPpg)} before` : "no playoff games yet"}
            />
            <Tile label="Longest win streak" value={p.streaks.win ? `${p.streaks.win.len} straight` : "–"} note={p.streaks.win ? `ended ${p.streaks.win.to.season} wk ${p.streaks.win.to.week}` : ""} />
            <Tile label="Longest skid" value={p.streaks.loss ? `${p.streaks.loss.len} straight` : "–"} note={p.streaks.loss ? `ended ${p.streaks.loss.to.season} wk ${p.streaks.loss.to.week}` : ""} />
            <Tile label="Owns" value={p.owns ? rival(p.owns.owner) : "Nobody yet"} note={p.owns ? `${wl(p.owns)} in ${p.owns.n} meetings${asTeam(p.owns.owner)}` : "no winning series"} small />
            <Tile label="Owned by" value={p.ownedBy ? rival(p.ownedBy.owner) : "Nobody yet"} note={p.ownedBy ? `${wl({ w: p.ownedBy.w, l: p.ownedBy.l, t: p.ownedBy.t })} in ${p.ownedBy.n}${asTeam(p.ownedBy.owner)}` : "no losing series"} small />
              </Tiles>
            </div>
          </details>
        </Block>

        <HowTheyBuild rid={team.rosterId} players={players} seasons={seasons} />

        <Block title="All-time team" aside="the best season each spot ever gave them">
          <ol className="divide-y divide-rule/70">
            {p.allTime.map((r, i) => (
              <li key={i} className="flex items-center gap-3 py-2 text-sm">
                <span className="smallcaps w-10 shrink-0 text-muted">{SLOT[r.slot] ?? r.slot}</span>
                <PosChip pos={r.pos} />
                <TeamLogo team={players[r.id]?.t} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{pname(r.id)}</span>
                  <span className="block text-xs text-muted">
                    {r.season} · {r.starts} {r.starts === 1 ? "start" : "starts"} · {fmtPts(r.pts / r.starts)} a week
                  </span>
                </span>
                <span className="font-display text-lg font-semibold tabular-nums">{fmtPts(r.pts)}</span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-muted">Points scored in {info.name}’s starting lineup that season, playoffs included. One spot per player.</p>
        </Block>

        <Block title="Season by season" aside="every year on Sleeper">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[30rem] text-sm">
              <thead>
                <tr className="smallcaps text-left text-muted">
                  {["Season", "Team", "Seed", "Record", "Points", "Finish"].map((h, i) => (
                    <th key={h} scope="col" className={`py-1.5 font-normal ${i >= 2 ? "text-right" : ""} ${i === 1 ? "pl-3" : ""}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-rule/70">
                {[...c.years].reverse().map((y) => (
                  <tr key={y.season}>
                    <td className="py-2 font-semibold tabular-nums">{y.season}</td>
                    <td className="max-w-40 truncate py-2 pl-3">{nameIn(y.season)}</td>
                    <td className="py-2 text-right tabular-nums">{y.reg ? `${ordinal(y.reg.rank)} of ${y.teams}` : "–"}</td>
                    <td className="py-2 text-right tabular-nums">{y.reg ? `${y.reg.w}–${y.reg.l}${y.reg.t ? `–${y.reg.t}` : ""}` : "–"}</td>
                    <td className="py-2 text-right tabular-nums">{y.reg ? fmtPts(y.reg.pf) : "–"}</td>
                    <td className={`py-2 text-right font-semibold ${y.place === 1 ? "text-gold-ink" : y.place === y.teams ? "text-brick" : ""}`}>
                      {y.place ? place(y.place, y.teams) : "In progress"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Block>
      </div>
    </article>
  );
}

/** Dynasty habits: this season's trades and pickups, the rookie draft, who they've held onto, roster age and picks. */
function HowTheyBuild({ rid, players, seasons }: { rid: number; players: Players; seasons: SeasonInput[] }) {
  const txs = useTransactions();
  const grades = useGrades(txs.data);
  const draft = useDraft(LEAGUE_ID);
  const picks = usePickTable();
  const { teams, byRoster } = useTeams();
  const byRosterNow = (r: number) => byRoster.get(r)?.name ?? `Team ${r}`;
  const rosterNow = useMemo(() => teams?.find((t) => t.rosterId === rid)?.roster.players ?? [], [teams, rid]);
  const pname = (id: string) => players[id]?.n ?? "Unknown player";

  const trades = useMemo(() => tradeSummary(rid, txs.data ?? [], grades?.trades), [rid, txs.data, grades]);
  const held = useMemo(() => longestHeld(seasons, rid, rosterNow), [seasons, rid, rosterNow]);
  const assetName = (a: Asset) => (a.kind === "player" ? pname(a.id) : a.kind === "pick" ? (a.player ? pname(a.player) : `${a.season} R${a.round}`) : `$${a.amount} FAAB`);
  const deal = (d: { side: { assets: Asset[] }; from: number[] }) =>
    `got ${d.side.assets.map(assetName).slice(0, 3).join(", ") || "nothing"} from ${d.from.map((r) => inSentence(byRosterNow(r))).join(" and ")}`;

  // Best rookie pick, graded exactly as the draft review grades it
  const bestPick = useMemo(() => {
    const d = draft.data;
    if (!d || d.draft.status !== "complete") return undefined;
    const mine = gradeRookies(d.picks, d.draft.season, seasons, players).rows.filter((r) => r.roster_id === rid).sort((a, b) => b.poe - a.poe)[0];
    const perRound = d.picks.filter((x) => x.round === 1).length || byRoster.size;
    return mine && { ...mine, label: pickLabel(mine.round, mine.pick_no, perRound), season: d.draft.season };
  }, [draft.data, seasons, players, rid, byRoster.size]);

  const ages = rosterNow.map((id) => players[id]).filter((x) => x && x.a && x.p !== "K" && x.p !== "DEF").map((x) => x!.a!);
  const avgAge = ages.length ? ages.reduce((a, b) => a + b, 0) / ages.length : undefined;
  const ownedPicks = picks.cells?.filter((x) => x.owner === rid) ?? [];
  const firsts = ownedPicks.filter((x) => x.round === 1).length;

  return (
    <Block title="How they build" aside="trades, pickups and the rookie draft, this season">
      <Tiles>
        <Tile
          label="Trades"
          value={String(trades.count)}
          note={
            !trades.topPartner
              ? "hasn’t made one yet"
              : trades.topPartner[1] >= 2
                ? `${trades.topPartner[1]} of them with ${inSentence(byRosterNow(trades.topPartner[0]))}`
                : `with ${trades.partners.size} different ${trades.partners.size === 1 ? "team" : "teams"}`
          }
        />
        <Tile label="Waiver and FA adds" value={String(trades.adds)} note="players picked up this season" />
        <Tile
          label="Best trade"
          value={trades.best ? `${fmtSigned(trades.best.net)} pts` : "–"}
          note={trades.best ? deal(trades.best) : trades.count ? "no trade has come out ahead yet" : "no trades yet"}
          small={!trades.best}
        />
        {trades.worst && <Tile label="One they’d take back" value={`${fmtSigned(trades.worst.net)} pts`} note={deal(trades.worst)} tone="text-brick" />}
        <Tile
          label="Best rookie pick"
          value={bestPick ? pname(bestPick.player_id) : "–"}
          note={bestPick ? `${bestPick.season} pick ${bestPick.label} · ${bestPick.pos}${bestPick.poe > 0 ? `, ${fmtPts(bestPick.poe)} over the slot` : ""}` : "no rookie picks yet"}
          small
        />
        <Tile label="Roster age" value={avgAge ? avgAge.toFixed(1) : "–"} note="average, not counting kickers and defenses" />
        <Tile label="Future picks" value={String(ownedPicks.length)} note={`${firsts} first-rounder${firsts === 1 ? "" : "s"} over the next ${picks.seasons?.length ?? 3} drafts`} />
      </Tiles>
      {held.length > 0 && (
        <div className="mt-4">
          <h5 className="text-sm font-semibold">Been with them longest</h5>
          <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {held.map(({ id, since }) => (
              <li key={id} className="flex items-center gap-1.5">
                <PosChip pos={players[id]?.p ?? "?"} />
                <TeamLogo team={players[id]?.t} size={20} />
                <span className="font-medium">{pname(id)}</span>
                <span className="text-xs text-muted">
                  since {since.season} wk {since.week}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-3 text-xs text-muted">Trade values use the same grades as Moves: lineup points added plus the dynasty outlook, minus what went the other way.</p>
    </Block>
  );
}

const SLOT: Record<string, string> = { SUPER_FLEX: "SF", FLEX: "FLX", DEF: "DEF" };

function Block({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3 border-b border-ink/80 pb-1.5">
        <h4 className="font-display text-xl font-semibold italic tracking-tight">{title}</h4>
        {aside && <span className="text-xs text-muted">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

// Each tile draws its own right and bottom rule, and the wrapper hides the ones on the outer edge, so a short last row leaves no hole
const Tiles = ({ children }: { children: ReactNode }) => (
  <div className="overflow-hidden rounded-xl border border-rule">
    <dl className="-mb-px -mr-px grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">{children}</dl>
  </div>
);

function Tile({ label, value, note, tone = "", small }: { label: string; value: string; note?: string; tone?: string; small?: boolean }) {
  return (
    <div className="min-w-0 border-b border-r border-rule bg-card p-3">
      <dt className="smallcaps text-muted">{label}</dt>
      <dd className={`mt-0.5 font-display font-semibold leading-tight ${small ? "text-lg" : "text-2xl tabular-nums"} ${tone}`}>{value}</dd>
      {note && <dd className="mt-0.5 text-xs leading-snug text-muted">{note}</dd>}
    </div>
  );
}
