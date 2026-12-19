// The one place the league ID lives. Override at build time with NEXT_PUBLIC_SLEEPER_LEAGUE_ID if the league rolls over.
export const LEAGUE_ID = process.env.NEXT_PUBLIC_SLEEPER_LEAGUE_ID ?? "1312100262151733248";

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
