// Saves every finished season (owners, rosters, brackets, every week's matchups) to public/seasons.json, so visitors load
// one file instead of ~22 Sleeper calls per past season. Finished seasons never change. Run by the deploy workflow.
// Any failure writes what it has (maybe nothing): the site loads whatever is missing from Sleeper, so a build never breaks over this.
import { writeFile, mkdir } from "node:fs/promises";
import { LEAGUE_ID } from "../lib/config.ts";

const API = "https://api.sleeper.app/v1";
const get = async (path) => {
  const res = await fetch(API + path);
  if (!res.ok) throw new Error(`${path} returned ${res.status}`);
  return res.json();
};

const out = {};
try {
  for (let id = LEAGUE_ID; id && id !== "0"; ) {
    const league = await get(`/league/${id}`);
    if (league.status === "complete") {
      const base = `/league/${id}`;
      const weeks = Array.from({ length: Number(league.settings.last_scored_leg ?? 0) }, (_, i) => i + 1);
      const [users, rosters, winners, losers, lists] = await Promise.all([
        get(`${base}/users`),
        get(`${base}/rosters`),
        get(`${base}/winners_bracket`),
        get(`${base}/losers_bracket`),
        Promise.all(weeks.map((w) => get(`${base}/matchups/${w}`))),
      ]);
      out[id] = { users, rosters, winners: winners ?? [], losers: losers ?? [], weeks: weeks.map((w, i) => [w, lists[i]]) };
    }
    id = league.previous_league_id;
  }
} catch (e) {
  console.warn(`Season snapshot stopped early (${e.message}); the site will load the rest from Sleeper`);
}

await mkdir("public", { recursive: true });
await writeFile("public/seasons.json", JSON.stringify(out));
console.log(`Wrote ${Object.keys(out).length} finished seasons to public/seasons.json`);
