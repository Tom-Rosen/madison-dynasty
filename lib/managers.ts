// Who runs each team, keyed by Sleeper username (team names change; usernames don't).
// bio is optional: fill it in and it shows on the Teams page under Meet the Managers.
export type ManagerInfo = { username: string; name: string; title?: string; bio?: string };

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
