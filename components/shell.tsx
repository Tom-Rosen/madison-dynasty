"use client";
import { GrainGradient } from "@paper-design/shaders-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useTeams } from "@/lib/league";
import { GlassPill, TabLabel } from "./glass-pill";
import { useIdentity } from "./identity";
import { Avatar } from "./ui";

const STATUS: Record<string, string> = {
  pre_draft: "Offseason",
  drafting: "Draft in progress",
  in_season: "Regular season",
  post_season: "Playoffs",
  complete: "Season complete",
};

const icon = (d: string) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

export function Shell({ children }: { children: ReactNode }) {
  const { me, signOut } = useIdentity();
  const { league, byRoster } = useTeams();
  const myTeam = me ? byRoster.get(me) : undefined;
  const path = usePathname().replace(/\/$/, "") || "/";

  const nav = [
    { href: "/", label: "News", match: path === "/", icon: icon("M4 4h13v16H6a2 2 0 0 1-2-2zM17 8h3v10a2 2 0 0 1-2 2M8 8h5M8 12h5M8 16h3") },
    { href: "/overview", label: "Overview", match: path.startsWith("/overview"), icon: icon("M4 20V10M10 20V4M16 20v-7M22 20H2") },
    { href: "/seasons", label: "Seasons", match: path.startsWith("/seasons"), icon: icon("M3 5h18v16H3zM3 10h18M8 3v4M16 3v4") },
    { href: "/transactions", label: "Moves", match: path.startsWith("/transactions"), icon: icon("M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7") },
    { href: "/picks", label: "Picks", match: path.startsWith("/picks"), icon: icon("M3 5h18v14H3zM3 10h18M9 5v14M15 5v14") },
    { href: "/history", label: "Records", match: path.startsWith("/history"), icon: icon("M8 21h8M12 16v5M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3") },
    { href: "/teams", label: "Teams", match: path.startsWith("/team"), icon: icon("M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z") },
  ];

  return (
    <div className="site flex min-h-dvh flex-col">
      <GrainGradient
        aria-hidden
        className="pointer-events-none fixed inset-0 -z-10"
        width="100%"
        height="100%"
        // the third stop was bright cream (#d7cbc6): it made noisy pale bands at the edges and under short pages
        colors={["#c7050c", "#990000", "#6b4744"]}
        colorBack="#121212"
        // still for visitors who ask for less motion (only read in the browser, so the static build doesn't care)
        speed={typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1}
        shape="wave"
        // Soft grain, so sharpness is invisible: at most one pixel per CSS pixel (a 3x phone otherwise draws ~2.8x more
        // every frame) and never past 1280x720, which is already under 1x on a desktop. Below 1x the grain turns blocky.
        maxPixelCount={typeof window !== "undefined" ? Math.min(1280 * 720, innerWidth * innerHeight) : 1280 * 720}
        minPixelRatio={1}
        softness={0.7}
        intensity={0.15}
        noise={0.3}
      />
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-ink text-sm font-semibold text-paper focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <header className="frost border-b border-rule">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 pt-4 sm:px-6">
          <div className="smallcaps truncate text-muted">
            {league ? `${league.season} · ${STATUS[league.status] ?? league.status}` : " "}
          </div>
          <button
            onClick={signOut}
            className="group relative flex min-w-0 items-center gap-2 rounded-lg border border-rule bg-card py-1 pl-1 pr-3 text-xs transition before:absolute before:-inset-y-2 before:inset-x-0 before:content-[''] hover:border-ink"
            aria-label={`Signed in as ${myTeam?.name ?? (me ? "my team" : "guest")}. Switch team`}
          >
            {myTeam ? <Avatar src={myTeam.avatar} name={myTeam.name} size={22} /> : <span className="grid h-[22px] w-[22px] place-items-center rounded-full bg-rule text-muted" aria-hidden><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg></span>}
            <span className="max-w-[9rem] truncate font-semibold">{myTeam?.name ?? (me ? "My team" : "Guest")}</span>
            <span className="text-muted group-hover:text-ink">· switch</span>
          </button>
        </div>
        <div className="mx-auto flex max-w-5xl items-end justify-between gap-6 px-4 pb-3 pt-2 sm:px-6">
          <Link href="/" className="font-display text-3xl font-semibold italic leading-none tracking-tight sm:text-4xl">
            Madison Dynasty
          </Link>
          <nav className="glass-host hidden gap-1 lg:flex" aria-label="Main">
            <GlassPill />
            {nav.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                aria-current={n.match ? "page" : undefined}
                className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm transition ${n.match ? "bg-ink/10 font-semibold text-ink" : "font-medium text-ink/70 hover:text-ink"}`}
              >
                <TabLabel>{n.label}</TabLabel>
              </Link>
            ))}
          </nav>
        </div>
              </header>

      <main id="main" tabIndex={-1} className="mx-2 my-3 mb-24 max-w-5xl liquid-glass relative flex-1 rounded-2xl px-4 pb-10 pt-6 sm:mx-auto sm:my-8 sm:w-full sm:px-6 sm:pt-10 lg:mb-8 lg:pb-16">{children}</main>

      {/* Phone and tablet tab bar */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 frost border-t border-rule pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="glass-host mx-auto flex max-w-md">
          <GlassPill className="my-1 rounded-2xl" />
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={n.match ? "page" : undefined}
              // 11px is the floor; seven tabs fit a phone only with short labels
              className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 whitespace-nowrap py-2.5 text-[11px] transition ${n.match ? "font-semibold text-ink" : "font-medium text-muted"}`}
            >
              {n.icon}
              <TabLabel>{n.label}</TabLabel>
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
