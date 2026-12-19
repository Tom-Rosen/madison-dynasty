// Downloads Sleeper's full NFL player list (~5 MB) and writes a trimmed copy to public/players.json.
// Run by the deploy workflow before every build (and daily on a schedule). Locally: `npm run players`.
import { writeFile, mkdir } from "node:fs/promises";

const POSITIONS = new Set(["QB", "RB", "WR", "TE", "K", "DEF"]);

const res = await fetch("https://api.sleeper.app/v1/players/nfl");
if (!res.ok) throw new Error(`Sleeper /players/nfl failed: ${res.status}`);
const all = await res.json();

const out = {};
for (const [id, p] of Object.entries(all)) {
  // Two-way players (e.g. a DB with WR eligibility) count under their first fantasy-relevant position
  const pos = [p.position, ...(p.fantasy_positions ?? [])].find((x) => POSITIONS.has(x));
  if (!pos) continue;
  const name = pos === "DEF" ? `${p.first_name} ${p.last_name}` : p.full_name ?? `${p.first_name} ${p.last_name}`;
  // Short keys keep the file small: n=name, p=position, t=NFL team, a=age
  out[id] = { n: name, p: pos, t: p.team ?? null, a: p.age ?? null };
}

if (Object.keys(out).length < 1000) throw new Error("Player list looks truncated; refusing to overwrite");
await mkdir("public", { recursive: true });
await writeFile("public/players.json", JSON.stringify(out));
console.log(`Wrote ${Object.keys(out).length} players to public/players.json`);
