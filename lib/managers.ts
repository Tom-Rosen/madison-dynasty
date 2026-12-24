// Who runs each team, keyed by Sleeper username (team names change; usernames don't).
// Optional, shown in each manager's file under Meet the Managers on the Teams page:
// nickname: the earned name, shown in quotes. bio: a written brief; until there is one, the file writes one from the numbers.
// hometown: puts the manager's dot on the map (lower 48 only); without one they get a chip under it.
export type Hometown = { city: string; lat: number; lon: number };
export type ManagerInfo = { username: string; name: string; title?: string; nickname?: string; bio?: string; hometown?: Hometown };

export const MANAGERS: ManagerInfo[] = [
  { username: "jkpond6", name: "JPo", title: "Commissioner", hometown: { city: "Newton, MA", lat: 42.337, lon: -71.209 } },
  { username: "cb1803", name: "Charles", hometown: { city: "New Berlin, WI", lat: 42.976, lon: -88.108 } },
  { username: "camschultz19", name: "Cam", hometown: { city: "Lake Mills, WI", lat: 43.081, lon: -88.912 } },
  { username: "TomTheBomb8", name: "Tom", hometown: { city: "Chesterfield, MO", lat: 38.663, lon: -90.577 } },
  { username: "tylermathews", name: "Tyler", hometown: { city: "Naperville, IL", lat: 41.786, lon: -88.147 } },
  { username: "aliao1", name: "Andrew", hometown: { city: "Aurora, IL", lat: 41.761, lon: -88.32 } },
  { username: "kylekunkel30", name: "Kyle", hometown: { city: "Naperville, IL", lat: 41.786, lon: -88.147 } },
  { username: "Jredeker", name: "Jackson", hometown: { city: "Wausau, WI", lat: 44.959, lon: -89.63 } },
  { username: "isaacreesor", name: "Isaac", hometown: { city: "Chaska, MN", lat: 44.789, lon: -93.602 } },
  { username: "jkincaide7", name: "Jake", hometown: { city: "Aurora, IL", lat: 41.761, lon: -88.32 } },
];

export const managerFor = (username: string) => MANAGERS.find((m) => m.username.toLowerCase() === username.toLowerCase());
