"use client";
import { RivalryGrid } from "./rivalry-grid";
import { SectionTitle } from "./ui";
import { inSentence, useHistory } from "@/lib/league";
import { seasonGames, series } from "@/lib/stats";

/** The all-time rivalry grid with a one-line lead about the most lopsided series. */
export function HeadToHead() {
  const { seasons, who, myOwner } = useHistory();
  if (!seasons) return null;
  const games = seasons.flatMap(seasonGames);
  const lopsided = [...series(games)].sort((x, y) => Math.abs(y.aw - y.bw) - Math.abs(x.aw - x.bw) || y.games.length - x.games.length)[0];
  const [boss, victim] = lopsided && lopsided.aw >= lopsided.bw ? [lopsided.a, lopsided.b] : [lopsided?.b, lopsided?.a];

  return (
    <section>
      <SectionTitle aside="every meeting on Sleeper, playoffs included">Head to head</SectionTitle>
      <p className="mb-4 max-w-prose text-sm text-muted">
        Read across: each cell is that row’s record against the column. Hover or tap a cell for the whole series.
        {lopsided && boss && victim && (
          <>
            {" "}Most one-sided so far: <strong className="text-ink">{inSentence(who(boss).name)}</strong> is {Math.max(lopsided.aw, lopsided.bw)}–{Math.min(lopsided.aw, lopsided.bw)} against{" "}
            <strong className="text-ink">{inSentence(who(victim).name)}</strong>.
          </>
        )}
      </p>
      <RivalryGrid games={games} who={who} me={myOwner} />
    </section>
  );
}
