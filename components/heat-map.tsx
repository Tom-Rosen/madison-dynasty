"use client";
// Bencho's "Heat map" block (MIT, bencho.dev/licence), adapted here to be the background of a card: it fills its box
// and holds the card's content, the field covers the whole box, and it is not a button (the card has links in it).
import { useEffect, useRef, type ReactNode } from "react";

/* ══ Heat field ═══════════════════════════════════════════
   A football field in flat, dull grey — until the hand comes.
   Around the cursor the lines turn into a heat map of their own
   shape: dark in the middle of every stroke, through the site's
   reds, to a white rim. Right under the pointer the heat opens up
   and the strokes thin, like something melting; leave and it fades
   back to grey.

   ── A FIELD, THEN A PALETTE ─────────────────────────────
   The lines are drawn once, blurred, into a grey field: bright in
   the thick of a stroke, fading at its edge. The cursor adds a
   soft round of heat to that field. Every pixel's brightness is
   then looked up in a 256-entry table of colours. Strokes close
   together overlap in the field, so they fuse where the heat
   pools — that is the liquid, and nothing animates it but the field.

   ── THE BLUR IS A SHADOW ────────────────────────────────
   ctx.filter is not in every Safari, shadowBlur is. The lines are
   drawn far off the canvas with their shadow thrown back on, so
   only the blurred shadow lands. */

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/* a thick line through a list of points */
function line(g: CanvasRenderingContext2D, pts: [number, number][]) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
}

/* (ours) a football field: a yard line every tenth of the width,
   and hash marks every two yards along both sidelines (the inbound
   rows would run behind a card's text). Thick enough that the blur
   still leaves a body the grey can read at rest */
function drawField(g: CanvasRenderingContext2D, w: number, h: number, r: number) {
  g.lineCap = "round";
  g.lineJoin = "round";
  g.lineWidth = 11 * r;
  for (let k = 1; k < 10; k++) line(g, [[(w * k) / 10, -10], [(w * k) / 10, h + 10]]);
  g.lineWidth = 6 * r;
  const tick = 12 * r;
  for (let k = 1; k < 50; k++) {
    if (k % 5 === 0) continue;
    const x = (w * k) / 50;
    for (const y of [4 * r, h - 4 * r - tick]) line(g, [[x, y], [x, y + tick]]);
  }
}

/* (ours) the palette, rim (0) to core (1), from the site's own
   background: a white rim, through the gradient's cream and reds,
   to a near-black core. Below the floor it is the card. */
const STOPS: [number, [number, number, number]][] = [
  [0.0, [255, 255, 255]],
  [0.18, [215, 203, 198]],
  [0.4, [199, 5, 12]],
  [0.66, [153, 0, 0]],
  [1.0, [18, 18, 18]],
];
const FLOOR = 34;

const LUT = (() => {
  const t = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i++) {
    if (i < FLOOR) {
      /* under the floor: nothing, so the card shows through */
      t[i * 4 + 3] = 0;
      continue;
    }
    const u = (i - FLOOR) / (255 - FLOOR);
    let k = 0;
    while (k < STOPS.length - 2 && u > STOPS[k + 1][0]) k++;
    const [u0, c0] = STOPS[k];
    const [u1, c1] = STOPS[k + 1];
    const f = clamp((u - u0) / (u1 - u0), 0, 1);
    for (let c = 0; c < 3; c++) t[i * 4 + c] = c0[c] + (c1[c] - c0[c]) * f;
    /* the rim fades in over the first stretch, so it is a glow at
       the edge rather than a hard line */
    t[i * 4 + 3] = 255 * clamp((i - FLOOR) / 26, 0, 1);
  }
  return t;
})();

/* ── and at rest, just grey ────────────────────────────────
   The field sits on the card as a flat, dull grey — solid where
   the heat would be, soft at the edge — and the heat map is only
   ever shown where the hand is. GREY_A is the grey's alpha per
   brightness: the stroke's body at full, a short soft edge. */
const GREY = [150, 150, 154];
const GREY_A = new Uint8ClampedArray(256);
for (let i = 0; i < 256; i++) GREY_A[i] = 255 * clamp((i - 70) / 45, 0, 1);

export function HeatMap({
  /* how much heat the cursor brings, 0..100 */
  heat = 60,
  /* how soft the lines are, 0..100 */
  soft = 50,
  /* how big the patch under the hand is, 0..100 */
  area = 50,
  /* (ours) the colour of the field at rest, Bencho's grey unless told */
  rest = GREY,
  /* (ours) how strongly the field shows at rest, 0..1; the heat is always full */
  restOpacity = 1,
  className = "",
  children,
}: {
  heat?: number;
  soft?: number;
  area?: number;
  rest?: number[];
  restOpacity?: number;
  className?: string;
  children?: ReactNode;
} = {}) {
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef<HTMLCanvasElement>(null);
  const st = useRef({
    base: null as HTMLCanvasElement | null,
    work: null as HTMLCanvasElement | null,
    px: 0.5, py: 0.5, tx: 0.5, ty: 0.5,
    power: 0, want: 0,
    grow: 0,
    raf: 0,
    ratio: 1,
    /* (ours) reduced motion: drawn once, at rest, with no melt-in and no heat */
    still: false,
  });
  const knobs = useRef({ heat, soft, area });
  knobs.current = { heat, soft, area };
  /* Area as a multiplier on every radius the hand has: half at 0,
     as it was at 50, half again at 100 */
  const spread = () => 0.5 + clamp(knobs.current.area, 0, 100) / 100;

  /* the lines, blurred, into the base field — redrawn when the
     softness changes, and here when the box resizes */
  const build = () => {
    const s = st.current;
    // shortcut: drawn at 1x, not the screen's 2x; it is all blur, and a card-sized field per frame is 4x the work at 2x
    const r = 1;
    s.ratio = r;
    // gone already: React drops the ref before effect cleanup runs, and the resize watcher can fire in between
    const el = box.current;
    if (!el) return;
    const w = Math.round(el.clientWidth * r), h = Math.round(el.clientHeight * r);
    if (!w || !h) return;
    const base = s.base ?? document.createElement("canvas");
    base.width = w; base.height = h;
    s.base = base;
    if (!s.work) s.work = document.createElement("canvas");
    s.work.width = w; s.work.height = h;
    const c = shown.current!;
    c.width = w; c.height = h;
    field();
  };

  /* the field itself, into the base at its current size */
  const field = () => {
    const s = st.current;
    const base = s.base!;
    const r = s.ratio;
    const w = base.width, h = base.height;
    const g = base.getContext("2d")!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.shadowColor = "transparent";
    g.fillStyle = "#000";
    g.fillRect(0, 0, w, h);
    const off = w * 3;
    g.shadowColor = "#fff";
    g.shadowBlur = (6 + (clamp(knobs.current.soft, 0, 100) / 100) * 16) * r;
    g.shadowOffsetX = off;
    g.strokeStyle = "#fff";
    /* drawn off the canvas so only the blurred shadow lands; twice over, so the thick of a stroke saturates */
    g.save();
    g.translate(-off, 0);
    drawField(g, w, h, r);
    drawField(g, w, h, r);
    g.restore();
  };

  /* one frame: base, plus heat at the cursor, through the palette */
  const paint = () => {
    const s = st.current;
    const c = shown.current;
    if (!c || !s.base || !s.work) return;
    const w = c.width, h = c.height;
    const g = s.work.getContext("2d", { willReadFrequently: true })!;
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    g.fillStyle = "#000";
    g.fillRect(0, 0, w, h);
    /* the field grows in from nothing when it first appears */
    g.globalAlpha = s.grow;
    g.drawImage(s.base, 0, 0);
    g.globalAlpha = 1;
    if (s.power > 0.002) {
      const cx = s.px * w, cy = s.py * h;
      const rad = (60 + (knobs.current.heat / 100) * 50) * s.ratio * spread();
      const amt = s.power * (0.35 + (knobs.current.heat / 100) * 0.55);
      /* the cursor COOLS the field: a multiply that dims it toward
         the middle of the pointer, so the dark cores open up into
         rings of red and cream and the strokes thin there — the
         lines melting under the hand */
      g.globalCompositeOperation = "multiply";
      const cool = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
      const v = (k: number) => Math.round(255 * (1 - amt * k));
      cool.addColorStop(0, `rgb(${v(1)},${v(1)},${v(1)})`);
      cool.addColorStop(0.45, `rgb(${v(0.6)},${v(0.6)},${v(0.6)})`);
      cool.addColorStop(1, "rgb(255,255,255)");
      g.fillStyle = cool;
      g.fillRect(0, 0, w, h);
    }
    const src = g.getImageData(0, 0, w, h).data;
    const out = c.getContext("2d")!.createImageData(w, h);
    const d = out.data;
    /* the reveal: how much heat map each pixel shows, a soft disc
       around the cursor scaled by how present the hand is. Outside
       it the field is grey. */
    const cx = s.px * w, cy = s.py * h;
    const R = (95 + (knobs.current.heat / 100) * 55) * s.ratio * spread();
    const R2 = R * R;
    const on = s.power;
    for (let y = 0, i = 0; y < h; y++) {
      const dy2 = (y - cy) * (y - cy);
      for (let x = 0; x < w; x++, i += 4) {
        const f = src[i];
        const v = f * 4;
        let m = 0;
        if (on > 0.002) {
          const q = ((x - cx) * (x - cx) + dy2) / R2;
          if (q < 1) {
            const t = 1 - q;
            m = on * t * t * (3 - 2 * t);
          }
        }
        const ga = GREY_A[f] * restOpacity;
        if (m <= 0) {
          d[i] = rest[0]; d[i + 1] = rest[1]; d[i + 2] = rest[2]; d[i + 3] = ga;
          continue;
        }
        const k = 1 - m;
        d[i] = rest[0] * k + LUT[v] * m;
        d[i + 1] = rest[1] * k + LUT[v + 1] * m;
        d[i + 2] = rest[2] * k + LUT[v + 2] * m;
        d[i + 3] = ga * k + LUT[v + 3] * m;
      }
    }
    c.getContext("2d")!.putImageData(out, 0, 0);
  };

  /* the loop runs only while something is moving */
  const run = () => {
    const s = st.current;
    if (s.raf) return;
    let prev = performance.now();
    const step = (t: number) => {
      const dt = Math.min(0.05, (t - prev) / 1000);
      prev = t;
      const k = 1 - Math.pow(0.002, dt);
      s.px += (s.tx - s.px) * k;
      s.py += (s.ty - s.py) * k;
      s.power += (s.want - s.power) * (1 - Math.pow(0.01, dt));
      s.grow = Math.min(1, s.grow + dt / 0.9);
      paint();
      const still = s.grow >= 1 && Math.abs(s.want - s.power) < 0.004 && Math.abs(s.tx - s.px) < 0.001 && Math.abs(s.ty - s.py) < 0.001;
      if (still && s.want === 0) s.power = 0;
      s.raf = still ? 0 : requestAnimationFrame(step);
      if (still) paint();
    };
    s.raf = requestAnimationFrame(step);
  };

  useEffect(() => {
    const s = st.current;
    s.still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    build();
    if (s.still) {
      s.grow = 1;
      paint();
    } else {
      s.grow = 0;
      run();
    }
    // the card grows and shrinks with its text and the window, and the field has to match it
    const ro = new ResizeObserver(() => { if (s.base) { build(); paint(); } });
    ro.observe(box.current!);
    return () => { ro.disconnect(); cancelAnimationFrame(s.raf); s.raf = 0; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* softness redraws the field without replaying the melt-in */
  useEffect(() => {
    if (!st.current.base) return;
    build();
    paint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soft]);

  const aim = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    const s = st.current;
    s.tx = (e.clientX - r.left) / r.width;
    s.ty = (e.clientY - r.top) / r.height;
  };

  return (
    <div
      ref={box}
      className={`heat ${className}`}
      onPointerEnter={(e) => { const s = st.current; if (s.still) return; aim(e); s.px = s.tx; s.py = s.ty; s.want = 1; run(); }}
      onPointerMove={(e) => { if (st.current.still) return; aim(e); st.current.want = 1; run(); }}
      onPointerLeave={() => { if (st.current.still) return; st.current.want = 0; run(); }}
    >
      <canvas ref={shown} className="heat-canvas" aria-hidden="true" />
      {children}
    </div>
  );
}
