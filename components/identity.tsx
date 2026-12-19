"use client";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { normalize, useTeams, type Team } from "@/lib/league";
import { Isthmus } from "./isthmus";
import { Avatar } from "./ui";

// Not real auth: it only tailors the view. The choice lives in memory only, so every visit starts at the gate.
const OLD_KEY = "md:team"; // where earlier versions saved the team; cleared so it doesn't linger

type Identity = { me: number | null; signOut: () => void };
const IdentityContext = createContext<Identity>({ me: null, signOut: () => {} });
export const useIdentity = () => useContext(IdentityContext);

export function IdentityGate({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState<string | null>(null);

  useEffect(() => localStorage.removeItem(OLD_KEY), []);

  const value = useMemo<Identity>(
    () => ({ me: choice && choice !== "guest" ? Number(choice) : null, signOut: () => setChoice(null) }),
    [choice]
  );

  if (choice === null) return <Login onChoose={setChoice} />;
  return <IdentityContext.Provider value={value}>{children}</IdentityContext.Provider>;
}

function Login({ onChoose }: { onChoose: (v: string) => void }) {
  const { teams, error: loadError } = useTeams();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [leaving, setLeaving] = useState(false);
  const q = normalize(text);

  // Let the map dive into the Capitol before the site appears (skipped with reduced motion)
  const enter = (v: string) => {
    if (leaving) return;
    setLeaving(true);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(() => onChoose(v), still ? 0 : 520);
  };

  const matches = useMemo(
    () =>
      q.length < 2 || !teams
        ? []
        : teams.filter((t) => normalize(t.name).includes(q) || normalize(t.owner).includes(q)),
    [q, teams]
  );

  const pick = (t: Team) => enter(String(t.rosterId));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (q === "guest") return enter("guest");
    const exact = teams?.find((t) => normalize(t.name) === q || normalize(t.owner) === q);
    if (exact) return pick(exact);
    if (matches.length === 1) return pick(matches[0]);
    setError(
      loadError ? "Sleeper isn’t answering, so we can’t check team names right now. Try again in a minute, or continue as guest." :
      !teams ? "Still pulling the league from Sleeper. Give it a second and try again." :
      matches.length ? "That matches more than one team. Tap yours below." :
      `Nobody in this league goes by “${text.trim()}”. Try your team name or Sleeper username, or type guest.`
    );
  };

  return (
    <main className={`relative min-h-dvh overflow-hidden md:grid md:grid-cols-[1.2fr_1fr] ${leaving ? "gate-leaving" : ""}`}>
      {/* the map melts into the paper below it on phones, beside it on desktop */}
      <div className="relative h-[52dvh] min-h-72 overflow-hidden [mask-image:linear-gradient(to_bottom,black_75%,transparent)] md:h-auto md:min-h-dvh md:[mask-image:linear-gradient(to_right,black_80%,transparent)]">
        {/* a little closer in on phones, where the band is short */}
        <div className="absolute inset-0 max-md:scale-[1.45]">
          <Isthmus className="gate-map absolute inset-0" />
        </div>
      </div>

      <div className="gate-panel relative mx-auto flex w-full max-w-md flex-col px-6 pb-10 md:max-w-lg md:justify-center md:px-12">
        <h1 className="animate-rise font-display text-6xl font-black italic leading-[0.9] tracking-tight [animation-delay:700ms] sm:text-7xl">
          Madison
          <br />
          Dynasty
        </h1>
        <p className="mt-5 animate-rise text-lg text-muted [animation-delay:850ms]">
          Ten managers. One trophy. Nine excuses. Which team is yours?
        </p>

        <form onSubmit={submit} className="mt-8 animate-rise [animation-delay:950ms]">
          <label htmlFor="team" className="smallcaps text-muted">
            Team name or Sleeper username
          </label>
          <div className="mt-2 flex items-center gap-2 border-b-2 border-ink pb-1 focus-within:border-brick">
            <input
              id="team"
              autoFocus
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError("");
              }}
              placeholder="e.g. Kraft Macaroni"
              className="min-w-0 flex-1 bg-transparent py-2 font-display text-2xl outline-none placeholder:text-ink/60 gate-input"
            />
            <button
              type="submit"
              aria-label="Enter"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink text-paper transition active:scale-95"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </button>
          </div>
          <p role="alert" className="mt-2 min-h-5 text-sm text-brick">{error}</p>

          {matches.length > 0 && (
            <ul className="mt-1 space-y-2">
              {matches.map((t) => (
                <li key={t.rosterId}>
                  <button
                    type="button"
                    onClick={() => pick(t)}
                    className="flex w-full items-center gap-3 rounded-xl border border-rule bg-card px-3 py-2.5 text-left transition hover:border-ink active:scale-[0.99]"
                  >
                    <Avatar src={t.avatar} name={t.name} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{t.name}</span>
                      <span className="block truncate text-xs text-muted">@{t.owner}</span>
                    </span>
                    <span className="text-muted">→</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </form>

        <button
          onClick={() => enter("guest")}
          className="mt-8 animate-rise [animation-delay:1050ms] self-start text-sm font-medium text-muted underline decoration-rule underline-offset-4 hover:text-ink"
        >
          Just here to judge? Continue as guest
        </button>
        <p className="mt-auto pt-10 text-xs text-muted md:mt-10">
          Map data ©{" "}
          <a href="https://www.openstreetmap.org/copyright" className="underline decoration-rule underline-offset-2 hover:text-ink">
            OpenStreetMap contributors
          </a>
        </p>
      </div>
    </main>
  );
}
