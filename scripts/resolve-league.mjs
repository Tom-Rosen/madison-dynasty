// Prints the newest league ID in this league's chain, so the site follows the league when it renews for a new season.
// Sleeper links seasons only backward (previous_league_id), so for each step we look through the members' leagues for
// next season and take the one whose previous_league_id is the current league. The commissioner is checked first.
// Any failure keeps the last ID found: the build should never break over this. Run by the deploy workflow.
import { LEAGUE_ID } from "../lib/config.ts";

const API = "https://api.sleeper.app/v1";
const get = async (path) => {
  const res = await fetch(API + path);
  if (!res.ok) throw new Error(`${path} returned ${res.status}`);
  return res.json();
};

async function nextLeague(id) {
  const [league, users] = await Promise.all([get(`/league/${id}`), get(`/league/${id}/users`)]);
  const members = [...users].sort((a, b) => Number(!!b.is_owner) - Number(!!a.is_owner));
  for (const u of members) {
    const leagues = (await get(`/user/${u.user_id}/leagues/nfl/${Number(league.season) + 1}`)) ?? [];
    const next = leagues.find((l) => l.previous_league_id === id);
    if (next) return next.league_id;
  }
  return null;
}

let id = LEAGUE_ID;
try {
  for (let next = await nextLeague(id); next; next = await nextLeague(id)) {
    console.error(`League renewed: ${id} -> ${next}`);
    id = next;
  }
} catch (e) {
  console.error(`League lookup failed, keeping ${id}: ${e.message}`);
}
console.log(id);
