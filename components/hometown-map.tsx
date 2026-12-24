"use client";
// Meet the Managers as a map: one dot per hometown (lib/managers.ts). Hover or focus a dot for the team; click it to open the file.
// The map zooms (pinch, ctrl/⌘ + scroll or trackpad pinch, double-click, the buttons) and pans by dragging once zoomed in.
// Dots that would overlap at the current zoom share one pin with a count; clicking it zooms in until they come apart.
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Team } from "@/lib/league";
import type { ManagerInfo } from "@/lib/managers";
import { Avatar } from "./ui";
import { FRAME, K, LAND, STATES, VIEW } from "./us-map";

const SCALE = VIEW.w / ((FRAME.e - FRAME.w) * K);
const GAP = 22; // px on screen: dots closer than this share a pin (each dot's tap area is this wide, so taps never land on a neighbor)
const SAME = 24; // px between managers from the same town, which no zoom can pull apart
const MAX_ZOOM = 24;

type View = { x: number; y: number; w: number }; // the part of the frame on screen, in map units
const FULL: View = { x: 0, y: 0, w: VIEW.w };
const hOf = (w: number) => (w * VIEW.h) / VIEW.w;
const clampW = (w: number) => Math.min(VIEW.w, Math.max(VIEW.w / MAX_ZOOM, w));
const clampView = ({ x, y, w }: View): View => {
  const cw = clampW(w);
  return { w: cw, x: Math.min(VIEW.w - cw, Math.max(0, x)), y: Math.min(VIEW.h - hOf(cw), Math.max(0, y)) };
};
const units = ({ lat, lon }: { lat: number; lon: number }): [number, number] => [(lon - FRAME.w) * K * SCALE, (FRAME.n - lat) * SCALE];

/** Every manager's dot on screen (px in a map `width` wide), grouped where dots would sit within GAP of one another (chained). */
function pins(managers: ManagerInfo[], view: View, width: number) {
  const px = width / view.w;
  const groups: { members: ManagerInfo[]; at: [number, number][] }[] = [];
  for (const m of managers) {
    const [ux, uy] = units(m.hometown!);
    const town = managers.filter((o) => o.hometown!.lat === m.hometown!.lat && o.hometown!.lon === m.hometown!.lon);
    // shortcut: same-town managers stack vertically, fine for Aurora beside Naperville; a town straight north/south of another would need a ring
    const p: [number, number] = [(ux - view.x) * px, (uy - view.y) * px + (town.indexOf(m) - (town.length - 1) / 2) * SAME];
    const near = groups.filter((g) => g.at.some(([x, y]) => Math.hypot(x - p[0], y - p[1]) < GAP));
    const merged = { members: [...near.flatMap((g) => g.members), m], at: [...near.flatMap((g) => g.at), p] };
    groups.splice(0, groups.length, ...groups.filter((g) => !near.includes(g)), merged);
  }
  return groups.map(({ members, at }) => ({
    key: members.map((m) => m.username).join(" "),
    members,
    x: at.reduce((s, [x]) => s + x, 0) / at.length,
    y: at.reduce((s, [, y]) => s + y, 0) / at.length,
  }));
}

type Props = {
  managers: ManagerInfo[];
  teamOf: (m: ManagerInfo) => Team | undefined;
  open?: string;
  me?: number | null;
  onPick: (username: string) => void;
};

export function HometownMap({ managers, teamOf, open, me, onPick }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [view, setView] = useState<View>(FULL);
  const live = useRef(FULL); // the view gestures read, ahead of React's render
  const tween = useRef(0);
  const apply = (v: View) => {
    live.current = v;
    setView(v);
  };

  useEffect(() => {
    const el = frame.current!;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const animateTo = (to: View) => {
    cancelAnimationFrame(tween.current);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return apply(to);
    const from = live.current;
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / 320);
      const e = 1 - (1 - t) ** 3;
      apply({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, w: from.w + (to.w - from.w) * e });
      if (t < 1) tween.current = requestAnimationFrame(step);
    };
    tween.current = requestAnimationFrame(step);
  };

  /** The view zoomed by `factor` about a point on screen (px in the frame), which stays put. */
  const zoomAt = (cx: number, cy: number, factor: number, v = live.current): View => {
    const w = clampW(v.w / factor);
    const [before, after] = [v.w / width, w / width];
    return clampView({ w, x: v.x + cx * (before - after), y: v.y + cy * (before - after) });
  };

  /** Zooms in as close as the group allows while all of it stays in view, so one tap pulls it apart (or into smaller groups). */
  const split = (members: ManagerInfo[]) => {
    const at = members.map((m) => units(m.hometown!));
    const xs = at.map(([x]) => x);
    const ys = at.map(([, y]) => y);
    const [spanX, spanY] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
    const w = Math.min(live.current.w / 1.5, Math.max(spanX / 0.7, (spanY / 0.6) * (VIEW.w / VIEW.h)));
    const cw = clampW(w);
    animateTo(clampView({ w: cw, x: (Math.min(...xs) + Math.max(...xs)) / 2 - cw / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 - hOf(cw) / 2 }));
  };

  // ctrl/⌘ + wheel (and a trackpad pinch, which arrives as ctrl + wheel) zooms; a plain wheel still scrolls the page
  useEffect(() => {
    const el = frame.current!;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      cancelAnimationFrame(tween.current);
      const r = el.getBoundingClientRect();
      apply(zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.004)));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  });

  // drag to pan, two fingers to pinch; a drag never counts as a click on the dot it started on
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef({ x: 0, y: 0 });
  const dragged = useRef(false);
  const local = (e: React.PointerEvent) => {
    const r = frame.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (!touches.current.size) {
      start.current = local(e);
      dragged.current = false;
    }
    touches.current.set(e.pointerId, local(e));
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = touches.current.get(e.pointerId);
    if (!prev) return;
    const cur = local(e);
    const v = live.current;
    if (touches.current.size === 1) {
      const zoomedIn = v.w < VIEW.w - 0.5;
      if (!zoomedIn || (!dragged.current && Math.hypot(cur.x - start.current.x, cur.y - start.current.y) < 6)) return;
      if (!dragged.current) frame.current!.setPointerCapture(e.pointerId);
      dragged.current = true;
      cancelAnimationFrame(tween.current);
      const k = v.w / width;
      apply(clampView({ w: v.w, x: v.x - (cur.x - prev.x) * k, y: v.y - (cur.y - prev.y) * k }));
    } else if (touches.current.size === 2) {
      dragged.current = true;
      cancelAnimationFrame(tween.current);
      const other = [...touches.current].find(([id]) => id !== e.pointerId)![1];
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y);
      const d1 = Math.hypot(cur.x - other.x, cur.y - other.y);
      const [mx0, my0, mx1, my1] = [(prev.x + other.x) / 2, (prev.y + other.y) / 2, (cur.x + other.x) / 2, (cur.y + other.y) / 2];
      const z = zoomAt(mx0, my0, d0 ? d1 / d0 : 1);
      const k = z.w / width;
      apply(clampView({ w: z.w, x: z.x - (mx1 - mx0) * k, y: z.y - (my1 - my0) * k }));
    }
    touches.current.set(e.pointerId, cur);
  };
  const onPointerEnd = (e: React.PointerEvent) => touches.current.delete(e.pointerId);

  const height = width ? (width * VIEW.h) / VIEW.w : 0;
  const zoomed = view.w < VIEW.w - 0.5;
  const zoomButton = (label: string, glyph: string, to: () => View, hidden = false) => (
    <button
      type="button"
      aria-label={label}
      onClick={() => animateTo(to())}
      tabIndex={hidden ? -1 : undefined}
      className={`frost grid size-9 place-items-center rounded-full border border-rule text-lg leading-none text-ink transition-opacity hover:border-gold ${
        hidden ? "pointer-events-none opacity-0" : ""
      }`}
    >
      {glyph}
    </button>
  );

  return (
    <div
      ref={frame}
      className="relative mt-2 select-none overflow-hidden rounded-2xl border border-rule bg-card"
      style={{ touchAction: zoomed ? "none" : "pan-y", cursor: zoomed ? "grab" : undefined }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onClickCapture={(e) => {
        if (dragged.current) {
          e.stopPropagation();
          e.preventDefault();
        }
        dragged.current = false;
      }}
      onDoubleClick={(e) => {
        if ((e.target as Element).closest("button")) return;
        const r = frame.current!.getBoundingClientRect();
        animateTo(zoomAt(e.clientX - r.left, e.clientY - r.top, 2));
      }}
    >
      <svg viewBox={`${view.x} ${view.y} ${view.w} ${hOf(view.w)}`} className="block h-auto w-full" aria-hidden="true">
        <path d={LAND} className="fill-ink/5 stroke-ink/15" strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
        <path d={STATES} className="fill-ink/10 stroke-ink/30" strokeWidth={0.8} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {width > 0 && (
        <ul>
          {pins(managers, view, width).map(({ key, members, x, y }) => {
            if (x < -GAP || y < -GAP || x > width + GAP || y > height + GAP) return null;
            const place = { below: y < height * 0.35, side: x < width * 0.2 ? "left-0" : x > width * 0.8 ? "right-0" : "left-1/2 -translate-x-1/2" };
            return (
              <li key={key} className="absolute" style={{ left: x, top: y }}>
                {members.length === 1 ? (
                  <Dot m={members[0]} team={teamOf(members[0])} on={open === members[0].username} me={me} {...place} onPick={onPick} />
                ) : (
                  <Pin members={members} teamOf={teamOf} open={open} me={me} {...place} onSplit={() => split(members)} />
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="absolute bottom-2 right-2 flex gap-1.5">
        {zoomButton("Show the whole map", "⤢", () => FULL, !zoomed)}
        {zoomButton("Zoom out", "−", () => zoomAt(width / 2, height / 2, 0.5))}
        {zoomButton("Zoom in", "+", () => zoomAt(width / 2, height / 2, 2))}
      </div>
    </div>
  );
}

type Place = { below: boolean; side: string };

/** The frosted card that shows above (or below) a dot on hover or keyboard focus. */
function Card({ below, side, children }: Place & { children: ReactNode }) {
  return (
    <div
      role="presentation"
      className={`frost pointer-events-none absolute z-10 w-max max-w-52 rounded-xl border border-rule px-3 py-2 text-ink opacity-0 shadow-lg transition-opacity group-hover:opacity-100 peer-focus-visible:opacity-100 ${side} ${
        below ? "top-3" : "bottom-3"
      }`}
    >
      {children}
    </div>
  );
}

/** One manager's dot, with their team card. Sits on its parent's point. */
function Dot({ m, team: t, on, me, onPick, ...place }: Place & {
  m: ManagerInfo;
  team?: Team;
  on: boolean;
  me?: number | null;
  onPick: (username: string) => void;
}) {
  return (
    <div className="group">
      <button
        type="button"
        aria-pressed={on}
        aria-controls="manager-file"
        aria-label={`${m.name}, ${t?.name ?? m.username}, ${m.hometown!.city}`}
        onClick={() => onPick(m.username)}
        className="peer absolute -translate-x-1/2 -translate-y-1/2 p-1"
      >
        <span
          className={`block size-3.5 rounded-full border-2 border-paper transition-transform group-hover:scale-125 ${
            on ? "scale-125 bg-brick ring-2 ring-brick/40" : t?.rosterId === me ? "bg-gold" : "bg-ink"
          }`}
        />
      </button>
      <Card {...place}>
        <div className="flex items-center gap-2">
          <Avatar src={t?.avatar ?? null} name={m.name} size={32} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight">{t?.name ?? m.name}</p>
            <p className="text-xs text-muted">
              {m.name} · {m.hometown!.city}
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}

/** Managers too close to tell apart at this zoom: one pin with a count, listing them on hover; clicking zooms in on them. */
function Pin({ members, teamOf, open, me, onSplit, ...place }: Place & {
  members: ManagerInfo[];
  teamOf: (m: ManagerInfo) => Team | undefined;
  open?: string;
  me?: number | null;
  onSplit: () => void;
}) {
  const towns = [...new Set(members.map((m) => m.hometown!.city))];
  const picked = members.some((m) => m.username === open);
  const mine = members.some((m) => teamOf(m)?.rosterId === me);
  return (
    <div className="group">
      <button
        type="button"
        aria-label={`${members.length} managers near ${towns.join(" and ")}: ${members.map((m) => m.name).join(", ")}. Zoom in to pick one.`}
        onClick={onSplit}
        className="peer absolute -translate-x-1/2 -translate-y-1/2 p-px"
      >
        <span
          className={`grid size-5 place-items-center rounded-full border-2 border-paper bg-ink text-[10px] font-bold tabular-nums text-paper transition-transform group-hover:scale-110 ${
            picked ? "ring-2 ring-brick" : mine ? "ring-2 ring-gold" : ""
          }`}
        >
          {members.length}
        </span>
      </button>
      <Card {...place}>
        <ul className="space-y-0.5 text-xs">
          {members.map((m) => (
            <li key={m.username}>
              <span className="font-semibold">{teamOf(m)?.name ?? m.name}</span>
              <span className="text-muted">
                {" "}
                · {m.name}, {m.hometown!.city}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-[11px] text-muted">Tap to zoom in</p>
      </Card>
    </div>
  );
}
