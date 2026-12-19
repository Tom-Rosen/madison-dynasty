// Pure pick-table logic (no imports) so it can be tested with `node --test`.

/** In Sleeper's traded_picks: roster_id = original team, owner_id = current holder. */
export type TradedPick = {
  season: string;
  round: number;
  roster_id: number;
  owner_id: number;
  previous_owner_id: number;
};

export type PickCell = { season: string; round: number; original: number; owner: number };

/** Every pick (seasons × rounds × teams), held by its original team unless traded_picks says otherwise. */
export function buildPickTable(
  seasons: string[],
  rounds: number,
  rosterIds: number[],
  traded: TradedPick[]
): PickCell[] {
  const owner = new Map(traded.map((t) => [`${t.season}-${t.round}-${t.roster_id}`, t.owner_id]));
  return seasons.flatMap((season) =>
    Array.from({ length: rounds }, (_, i) => i + 1).flatMap((round) =>
      rosterIds.map((original) => ({
        season,
        round,
        original,
        owner: owner.get(`${season}-${round}-${original}`) ?? original,
      }))
    )
  );
}

/** Rookie drafts happen before the season, so once a league is past drafting the next pick class is next year's. */
export function futureSeasons(season: string, status: string, count = 3): string[] {
  const first = Number(season) + (status === "pre_draft" || status === "drafting" ? 0 : 1);
  return Array.from({ length: count }, (_, i) => String(first + i));
}
