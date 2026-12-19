// The one place the league ID lives. The deploy workflow sets NEXT_PUBLIC_SLEEPER_LEAGUE_ID to the newest season
// (scripts/resolve-league.mjs), so this fallback only needs changing if the league is ever recreated from scratch.
// || not ??: an empty value from a failed lookup must still fall back
export const LEAGUE_ID = process.env.NEXT_PUBLIC_SLEEPER_LEAGUE_ID || "1312100262151733248";

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
