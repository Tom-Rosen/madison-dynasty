"use client";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTeams } from "@/lib/league";
import { PixelMap } from "./pixel-map";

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

// Where card i of the ten sits: stacked as a deck in the middle, or parted into two curved wings like a curtain
function place(i: number, total: number, phase: "map" | "deck" | "split") {
  const side = i % 2 === 0 ? -1 : 1;
  const row = Math.floor(i / 2);
  const rows = Math.ceil(total / 2);
  const norm = rows > 1 ? row / (rows - 1) - 0.5 : 0; // -0.5 at the top of a wing, 0.5 at the bottom
  const zIndex = side < 0 ? i + 1 : total - i;
  if (phase !== "split") {
    const drop = phase === "map" ? 40 : 0;
    return {
      zIndex,
      opacity: phase === "map" ? 0 : 1,
      transform: `translate(-50%, -50%) translate(${side * row * 4}px, ${norm * 10 + drop}px) rotate(${side * row * 2}deg)`,
    };
  }
  const arch = Math.cos(norm * Math.PI) * 2.5; // middle cards bow outward
  return {
    zIndex,
    transitionDelay: `${row * 50}ms`,
    transform: `translate(-50%, -50%) translate(${side * (34 + arch)}vw, ${norm * 66}dvh) rotate(${side * norm * 18}deg)`,
  };
}

function Login({ onChoose }: { onChoose: (v: string) => void }) {
  const { teams, error } = useTeams();
  const [chosen, setChosen] = useState<string | null>(null);
  const [mapDone, setMapDone] = useState(false);
  const [phase, setPhase] = useState<"map" | "deck" | "split">("map");
  const sorted = useMemo(() => teams && [...teams].sort((a, b) => a.name.localeCompare(b.name)), [teams]);

  // Once the map has drawn and the teams are in: deal the deck, then part it
  useEffect(() => {
    if (!mapDone || !sorted) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setPhase("split");
    setPhase("deck");
    const t = setTimeout(() => setPhase("split"), 550);
    return () => clearTimeout(t);
  }, [mapDone, sorted]);

  // Let the map dive into the Capitol before the site appears (skipped with reduced motion)
  const enter = (v: string) => {
    if (chosen) return;
    setChosen(v);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(() => onChoose(v), still ? 0 : 520);
  };

  const open = phase === "split";
  return (
    <main className={`site relative h-dvh overflow-hidden bg-paper ${chosen ? "gate-leaving" : ""}`}>
      <div className="gate-map absolute inset-0 overflow-hidden">
        <PixelMap onDone={() => setMapDone(true)} />
      </div>

      <div className="gate-panel absolute inset-0 grid place-items-center">
        {/* the title waits behind the deck and shows once the curtain parts, on a sign drawn like the map */}
        <PixelFrame
          glass
          className={`max-w-[56vw] transition-opacity duration-500 translate-y-[14dvh] md:max-w-md ${
            open || error ? "opacity-100 delay-300" : "pointer-events-none opacity-0"
          }`}
          inner="flex flex-col items-center px-4 py-4 text-center md:px-8 md:py-6"
        >
          <h1 className="font-pixel text-[40px] uppercase leading-[0.8] sm:text-5xl md:text-[72px]">
            Madison
            <br />
            Dynasty
          </h1>
          <p className="mt-3 text-xs text-muted md:mt-4 md:text-base">Ten managers. One trophy. Nine excuses.</p>
          {error ? (
            <p role="alert" className="mt-4 text-sm text-brick">
              Sleeper isn’t answering, so the teams can’t load right now. Try again in a minute, or continue as guest.
            </p>
          ) : (
            <p className="mt-4 flex items-center gap-2 font-pixel text-xl uppercase text-brick md:mt-5 md:text-2xl">
              <PixelArrow /> Pick your team <PixelArrow flip />
            </p>
          )}
          <button
            onClick={() => enter("guest")}
            className="mt-3 text-xs font-medium text-muted underline decoration-rule underline-offset-4 hover:text-ink md:mt-4 md:text-sm"
          >
            Just here to judge? Continue as guest
          </button>
        </PixelFrame>

        {sorted && (
          <ul aria-label="Teams" inert={!open} className="pointer-events-none absolute inset-0">
            {sorted.map((t, i) => {
              const mine = chosen === String(t.rosterId);
              return (
                <li
                  key={t.rosterId}
                  style={place(i, sorted.length, phase)}
                  className="absolute left-1/2 top-1/2 transition-[transform,opacity] duration-[900ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
                >
                  <button
                    onClick={() => enter(String(t.rosterId))}
                    className={`gate-card group pointer-events-auto block w-[72px] text-left transition duration-300 md:w-[92px] ${
                      mine ? "scale-125" : chosen ? "opacity-0" : "motion-safe:hover:scale-110 motion-safe:focus-visible:scale-110"
                    }`}
                  >
                    <PixelFrame inner="p-1">
                      <PixelAvatar src={t.avatar} name={t.name} crisp={mine} />
                      <span className="mt-1 line-clamp-2 min-h-[2lh] text-center font-pixel text-[15px] uppercase leading-[0.85] md:text-lg md:leading-[0.85]">
                        {t.name}
                      </span>
                    </PixelFrame>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {mapDone && !sorted && !error && (
          <p className="absolute bottom-12 text-sm text-muted">Pulling the league from Sleeper…</p>
        )}
      </div>

      <p className="absolute inset-x-0 bottom-2 text-center text-[10px] text-muted">
        Map data ©{" "}
        <a href="https://www.openstreetmap.org/copyright" className="underline decoration-rule underline-offset-2 hover:text-ink">
          OpenStreetMap contributors
        </a>
      </p>
    </main>
  );
}

/** A box drawn like the map: stepped pixel corners, an ink outline and a hard shadow. Glass: see-through and
 *  blurred instead, with the outline drawn as a ring and no shadow (a filter above it would stop the blur). */
function PixelFrame({ children, className = "", inner = "", glass = false }: { children: ReactNode; className?: string; inner?: string; glass?: boolean }) {
  if (glass)
    return (
      <div className={className}>
        <div className="pixel-corners relative bg-paper/50 p-[3px] backdrop-blur-md">
          <div aria-hidden className="pixel-ring absolute inset-0 bg-ink" />
          <div className={`relative ${inner}`}>{children}</div>
        </div>
      </div>
    );
  return (
    <div className={`[filter:drop-shadow(3px_3px_0_#000)] ${className}`}>
      <div className="pixel-corners bg-ink p-[3px]">
        <div className={`pixel-corners frost ${inner}`}>{children}</div>
      </div>
    </div>
  );
}

/** The team's Sleeper avatar redrawn at 16x16 so it matches the map; the real image shows on hover and once chosen. */
function PixelAvatar({ src, name, crisp }: { src: string | null; name: string; crisp: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    if (!src) return;
    const img = new Image();
    img.onload = () => ref.current?.getContext("2d")?.drawImage(img, 0, 0, 16, 16);
    img.onerror = () => setBroken(true);
    img.src = src;
  }, [src]);
  if (!src || broken) {
    return (
      <span aria-hidden className="grid aspect-square w-full place-items-center bg-field font-pixel text-4xl text-paper">
        {name.replace(/[^\p{L}\p{N}]/gu, "").charAt(0).toUpperCase() || "?"}
      </span>
    );
  }
  return (
    <span className="relative block aspect-square w-full overflow-hidden bg-rule">
      <canvas ref={ref} width={16} height={16} aria-hidden className="absolute inset-0 h-full w-full [image-rendering:pixelated]" />
      {/* eslint-disable-next-line @next/next/no-img-element -- static export, small Sleeper thumbnail */}
      <img
        src={src}
        alt=""
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
          crisp ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
        }`}
      />
    </span>
  );
}

/** A blinking pixel arrow pointing out at the team cards. */
function PixelArrow({ flip = false }: { flip?: boolean }) {
  return (
    <svg viewBox="0 0 4 7" aria-hidden shapeRendering="crispEdges" className={`h-[0.7em] fill-current motion-safe:animate-blink ${flip ? "" : "-scale-x-100"}`}>
      <path d="M0 0h1v1h1v1h1v1h1v1h-1v1h-1v1h-1v1h-1z" />
    </svg>
  );
}
