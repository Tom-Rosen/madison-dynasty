// Who runs each team, keyed by Sleeper username (team names change; usernames don't).
// Optional, shown in each manager's file under Meet the Managers on the Teams page:
// nickname: the earned name, shown in quotes. bio: a written brief; until there is one, the file writes one from the numbers.
export type ManagerInfo = { username: string; name: string; title?: string; nickname?: string; bio?: string };

export const MANAGERS: ManagerInfo[] = [
  { username: "jkpond6", name: "JPo", title: "Commissioner" },
  { username: "cb1803", name: "Charles" },
  { username: "camschultz19", name: "Cam" },
  { username: "TomTheBomb8", name: "Tom" },
  { username: "tylermathews", name: "Tyler" },
  { username: "aliao1", name: "Andrew" },
  { username: "kylekunkel30", name: "Kyle" },
  { username: "Jredeker", name: "Jackson" },
  { username: "isaacreesor", name: "Isaac" },
  { username: "jkincaide7", name: "Jake" },
];

export const managerFor = (username: string) => MANAGERS.find((m) => m.username.toLowerCase() === username.toLowerCase());
