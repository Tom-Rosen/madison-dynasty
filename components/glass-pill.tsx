"use client";
// A pill of liquid glass for a row of tabs (after Edo Lunardi's glass menu lens). The chosen tab is just bold; the
// glass shows only while the mouse or keyboard focus is on the row: it glides out from the chosen tab, follows the
// hand from tab to tab, magnifies the label under it, and fades where it is when the hand leaves. A choice made
// without hovering (a tap on a phone) gets one glide from the old tab to the new before the glass fades.
// Put it first inside the row, and give the row the glass-host class (app/globals.css).
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

const ACTIVE = '[aria-pressed="true"], [aria-current="page"]';
// Springs (stiffness, damping, per second). The edge in front is stiff and the one behind looser, so the pill
// stretches as it travels and its tail catches up with a small wobble; a touch under-damped on purpose, as that
// wobble is the liquid. Springs keep their speed when the target moves, so a change of mind mid-glide stays smooth.
const LEAD = { k: 520, c: 34 };
const TRAIL = { k: 240, c: 26 };
const VERT = { k: 420, c: 41 };

type Box = { l: number; r: number; t: number; b: number };
const EDGES = ["l", "r", "t", "b"] as const;
const box = (el: HTMLElement): Box => ({ l: el.offsetLeft, r: el.offsetLeft + el.offsetWidth, t: el.offsetTop, b: el.offsetTop + el.offsetHeight });

/** A tab's label, over an invisible semibold copy that holds its width, so the chosen tab's weight moves nothing. */
export function TabLabel({ children }: { children: ReactNode }) {
  return (
    <span className="inline-grid justify-items-center">
      <span className="col-start-1 row-start-1">{children}</span>
      <span aria-hidden className="invisible col-start-1 row-start-1 font-semibold">
        {children}
      </span>
    </span>
  );
}

export function GlassPill({ className = "rounded-full" }: { className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const s = useRef({
    x: null as Box | null, // where the pill is
    v: { l: 0, r: 0, t: 0, b: 0 },
    goal: null as Box | null,
    o: 0, // opacity
    show: false,
    hover: null as HTMLElement | null, // the tab the hand or focus is on
    active: null as HTMLElement | null, // the chosen tab
    lens: null as HTMLElement | null, // the tab shown magnified
    flash: false, // a glide to a new choice made without hovering
    raf: 0,
    still: false, // reduced motion: no glide, just a fade
  }).current;

  const draw = () => {
    const pill = ref.current;
    if (!pill || !s.x || !s.goal) return;
    const want = s.goal.r - s.goal.l;
    // stretched wide, it thins a little, like a drop pulled along
    const squash = 1 - Math.min(0.14, (Math.max(0, s.x.r - s.x.l - want) / Math.max(want, 1)) * 0.3);
    pill.style.left = `${s.x.l}px`;
    pill.style.width = `${s.x.r - s.x.l}px`;
    pill.style.top = `${s.x.t}px`;
    pill.style.height = `${s.x.b - s.x.t}px`;
    pill.style.opacity = String(s.o);
    pill.style.transform = `scaleY(${squash})`;
  };

  const step = (now: number, last: number) => {
    // a frame's timestamp can come before the moment it was asked for; never step backwards
    const dt = Math.max(0, Math.min(1 / 30, (now - last) / 1000));
    const x = s.x!, g = s.goal!, v = s.v;
    const right = (g.l + g.r) / 2 > (x.l + x.r) / 2;
    for (const e of EDGES) {
      const { k, c } = e === "t" || e === "b" ? VERT : (e === "r") === right ? LEAD : TRAIL;
      v[e] += (k * (g[e] - x[e]) - c * v[e]) * dt;
      x[e] += v[e] * dt;
    }
    s.o += ((s.show ? 1 : 0) - s.o) * (1 - Math.exp(-dt * 20));
    const settled = EDGES.every((e) => Math.abs(g[e] - x[e]) < 0.3 && Math.abs(v[e]) < 4) && Math.abs((s.show ? 1 : 0) - s.o) < 0.02;
    if (settled && s.flash) {
      s.flash = false;
      update(); // arrived at the new choice: now fade
    }
    draw();
    if (settled && !s.show) {
      s.o = 0;
      draw();
      s.raf = 0;
    } else if (settled) s.raf = 0;
    else s.raf = requestAnimationFrame((t) => step(t, now));
  };

  const update = () => {
    const target = s.hover ?? s.active;
    s.show = !!target && (!!s.hover || s.flash);
    if (!target) return;
    // leaving, the glass fades where it is rather than flying home
    if (s.show || !s.x) s.goal = box(target);
    // appearing from nothing: start on the chosen tab, so the glass is seen to come from it
    if (!s.x || (s.show && s.o < 0.05 && !s.flash)) {
      s.x = box(s.active && s.active.isConnected ? s.active : target);
      s.v = { l: 0, r: 0, t: 0, b: 0 };
    }
    const lens = s.show ? target : null;
    if (lens !== s.lens) {
      s.lens?.removeAttribute("data-lens");
      lens?.setAttribute("data-lens", "");
      s.lens = lens;
    }
    if (s.still) {
      s.x = { ...s.goal! };
      s.o = s.show ? 1 : 0;
      draw();
      return;
    }
    if (!s.raf) {
      const t = performance.now();
      s.raf = requestAnimationFrame((now) => step(now, t));
    }
  };

  // every render: the chosen tab may have changed
  useLayoutEffect(() => {
    const a = ref.current?.parentElement?.querySelector<HTMLElement>(ACTIVE) ?? null;
    if (a === s.active) return;
    const prev = s.active;
    s.active = a;
    if (prev?.isConnected && a && !s.hover) {
      // chosen without hovering: glide from the old tab to the new, then fade
      s.flash = true;
      if (s.o < 0.05) {
        s.x = box(prev);
        s.v = { l: 0, r: 0, t: 0, b: 0 };
      }
    }
    update();
  });

  useEffect(() => {
    const pill = ref.current!;
    const host = pill.parentElement!;
    s.still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // the row's own child that holds the event's target (a tab), never the pill
    const tab = (t: EventTarget | null) => {
      let n = t as HTMLElement | null;
      while (n && n.parentElement !== host) n = n.parentElement;
      return n === pill ? null : n;
    };
    const to = (el: HTMLElement | null) => {
      if (el === s.hover) return;
      s.hover = el;
      update();
    };
    // touch has no hover: a tap's pointerover and pointerleave would only jiggle the pill before the choice lands
    const over = (e: PointerEvent) => e.pointerType !== "touch" && tab(e.target) && to(tab(e.target));
    const leave = (e: PointerEvent) => e.pointerType !== "touch" && to(null);
    const focusIn = (e: FocusEvent) => to(tab(e.target));
    const focusOut = (e: FocusEvent) => !host.contains(e.relatedTarget as Node | null) && to(null);
    host.addEventListener("pointerover", over);
    host.addEventListener("pointerleave", leave);
    host.addEventListener("focusin", focusIn);
    host.addEventListener("focusout", focusOut);
    const ro = new ResizeObserver(update);
    ro.observe(host);
    return () => {
      host.removeEventListener("pointerover", over);
      host.removeEventListener("pointerleave", leave);
      host.removeEventListener("focusin", focusIn);
      host.removeEventListener("focusout", focusOut);
      ro.disconnect();
      cancelAnimationFrame(s.raf);
      s.raf = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <span ref={ref} aria-hidden className={`glass-pill ${className}`} />;
}
