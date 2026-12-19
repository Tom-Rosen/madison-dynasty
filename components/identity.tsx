"use client";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { normalize, useTeams, type Team } from "@/lib/league";
import { Avatar } from "./ui";

// Not real auth: it only tailors the view. The choice is kept in this browser's localStorage.
const KEY = "md:team";

type Identity = { me: number | null; signOut: () => void };
const IdentityContext = createContext<Identity>({ me: null, signOut: () => {} });
export const useIdentity = () => useContext(IdentityContext);

export function IdentityGate({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState<string | null | undefined>(undefined); // undefined = not read yet

  useEffect(() => setChoice(localStorage.getItem(KEY)), []);

  const choose = (v: string | null) => {
    if (v === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, v);
    setChoice(v);
  };

  const value = useMemo<Identity>(
    () => ({ me: choice && choice !== "guest" ? Number(choice) : null, signOut: () => choose(null) }),
    [choice]
  );

  if (choice === undefined) return <div className="min-h-dvh" />;
  if (choice === null) return <Login onChoose={choose} />;
  return <IdentityContext.Provider value={value}>{children}</IdentityContext.Provider>;
}

function Login({ onChoose }: { onChoose: (v: string) => void }) {
  const { teams, error: loadError } = useTeams();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const q = normalize(text);

  const matches = useMemo(
    () =>
      q.length < 2 || !teams
        ? []
        : teams.filter((t) => normalize(t.name).includes(q) || normalize(t.owner).includes(q)),
    [q, teams]
  );

  const pick = (t: Team) => onChoose(String(t.rosterId));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (q === "guest") return onChoose("guest");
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
    <main className="relative flex min-h-dvh flex-col overflow-hidden px-6 py-10">
      {/* field-line backdrop */}
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.07] [background:repeating-linear-gradient(90deg,var(--color-field)_0_1px,transparent_1px_10%)]" />
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-gold-soft blur-3xl" />

      <div className="relative mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
        <h1 className="animate-rise font-display text-6xl font-black italic leading-[0.9] tracking-tight [animation-delay:60ms] sm:text-7xl">
          Madison
          <br />
          Dynasty
        </h1>
        <div className="mt-5 h-[5px] w-full animate-rise border-y border-ink [animation-delay:120ms]" />
        <p className="mt-5 animate-rise text-lg text-muted [animation-delay:160ms]">
          Ten managers. One trophy. Nine excuses. Which team is yours?
        </p>

        <form onSubmit={submit} className="mt-8 animate-rise [animation-delay:220ms]">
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
              className="min-w-0 flex-1 bg-transparent py-2 font-display text-2xl outline-none placeholder:text-ink/60"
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
          onClick={() => onChoose("guest")}
          className="mt-8 self-start text-sm font-medium text-muted underline decoration-rule underline-offset-4 hover:text-ink"
        >
          Just here to judge? Continue as guest
        </button>
      </div>
    </main>
  );
}
