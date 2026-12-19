// Downloads Sleeper's full NFL player list (~5 MB) and writes a trimmed copy to public/players.json.
// Run by the deploy workflow before every build (and daily on a schedule). Locally: `npm run players`.
// If Sleeper is down or sends a short list, PLAYERS_FALLBACK_URL (the live site's copy) is reused so deploys aren't blocked.
import { writeFile, mkdir } from "node:fs/promises";

const POSITIONS = new Set(["QB", "RB", "WR", "TE", "K", "DEF"]);

function check(players, source) {
  const n = Object.keys(players ?? {}).length;
  if (n < 1000) throw new Error(`${source} returned only ${n} players; refusing to use it`);
  return players;
}

async function fromSleeper() {
  const res = await fetch("https://api.sleeper.app/v1/players/nfl");
  if (!res.ok) throw new Error(`Sleeper /players/nfl failed: ${res.status}`);
  const out = {};
  for (const [id, p] of Object.entries(await res.json())) {
    // Two-way players (e.g. a DB with WR eligibility) count under their first fantasy-relevant position
    const pos = [p.position, ...(p.fantasy_positions ?? [])].find((x) => POSITIONS.has(x));
    if (!pos) continue;
    const name = pos === "DEF" ? `${p.first_name} ${p.last_name}` : p.full_name ?? `${p.first_name} ${p.last_name}`;
    // Short keys keep the file small: n=name, p=position, t=NFL team, a=age, i=injury status, d=depth chart spot (last two only when set)
    out[id] = { n: name, p: pos, t: p.team ?? null, a: p.age ?? null };
    if (p.injury_status) out[id].i = p.injury_status;
    if (p.depth_chart_order) out[id].d = p.depth_chart_order;
  }
  return check(out, "Sleeper");
}

async function fromLiveSite(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} failed: ${res.status}`);
  return check(await res.json(), url);
}

let players;
try {
  players = await fromSleeper();
} catch (e) {
  const fallback = process.env.PLAYERS_FALLBACK_URL;
  if (!fallback) throw e;
  console.warn(`${e.message}. Reusing the published list from ${fallback}`);
  players = await fromLiveSite(fallback);
}

await mkdir("public", { recursive: true });
await writeFile("public/players.json", JSON.stringify(players));
console.log(`Wrote ${Object.keys(players).length} players to public/players.json`);
