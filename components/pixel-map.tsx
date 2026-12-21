"use client";
// The login backdrop: downtown Madison from OpenStreetMap data (components/madison-map.ts), painted small onto a hidden
// canvas, then shown as dithered pixels that light up in a gold wave from the Capitol. The lakes keep glinting after.
import { useEffect, useRef } from "react";
import { AVENUES, CAMP_RANDALL, MENDOTA, MONONA, PARKS, POINTS, STREETS, WINGRA, YAHARA } from "./madison-map";

const VIEW = { x: -60, y: 0, w: 1000, h: 750 }; // the data's frame
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]; // 4x4 ordered-dither thresholds
const SPREAD = 40; // how far the dither pushes a color before snapping it to the palette
const WAVE = 950; // ms for the wave to cross the map
const FLASH = 130; // ms each pixel shows gold before its real color
const CAP = 0.5; // the Capitol's size against the map
const REACH = 7; // cells around the pointer that turn to type
const TRAIL = 1200; // ms for a cell of the wake to cool back to a pixel
const GLYPHS = " .:-=+*#%@"; // thin to thick, by heat

type RGB = [number, number, number];
const hex = (h: string): RGB => {
  const n = parseInt(h.trim().replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as RGB;
const css = ([r, g, b]: RGB) => `rgb(${r},${g},${b})`;

function palette() {
  // The site's night palette (the grain gradient's black, reds and cream, with blue lakes), fixed here rather than read from the CSS
  // tokens: inside the site several tokens are see-through, and every map pixel needs a solid color.
  const [paper, rule, lakeSoft, lake, ink, muted, brick, gold, field, fieldSoft, card] = [
    "#121212", "#2a2626", "#0f1d29", "#2f6684", "#d7cbc6", "#8a807b", "#ff3b30", "#d9b24a", "#62c093", "#1c211d", "#ede6e1",
  ].map(hex);
  return {
    // index 0 is bare paper (left undrawn); WATER marks the indexes that glint
    colors: [paper, rule, lakeSoft, mix(lakeSoft, lake, 0.35), mix(lakeSoft, lake, 0.65), lake, ink, muted, brick, gold, field, fieldSoft,
      mix(paper, ink, 0.3), mix(paper, ink, 0.6)],
    WATER: new Set([2, 3, 4, 5]),
    paper, lake, lakeSoft, ink, brick, gold, fieldSoft, card, rule,
  };
}

/** Paint the map at grid resolution: one canvas pixel per map pixel. */
function paint(g: CanvasRenderingContext2D, s: number, p: ReturnType<typeof palette>) {
  const min = (w: number) => Math.max(w, 0.9 / s); // keep thin lines at least most of a pixel wide
  g.fillStyle = css(p.paper);
  g.fillRect(VIEW.x - 500, VIEW.y - 500, VIEW.w + 1000, VIEW.h + 1000);
  g.fillStyle = css(p.fieldSoft);
  g.fill(new Path2D(PARKS));

  g.lineJoin = g.lineCap = "round";
  for (const d of [MENDOTA, MONONA, WINGRA]) {
    const lake = new Path2D(d);
    g.save();
    g.clip(lake, "evenodd");
    // deep in the middle, shallow at the shore: bands of depth that the dither turns into texture
    g.fillStyle = css(mix(p.lakeSoft, p.lake, 0.85));
    g.fill(lake, "evenodd");
    for (let k = 8; k >= 1; k--) {
      g.strokeStyle = css(mix(p.lakeSoft, p.lake, 0.1 + k * 0.09));
      g.lineWidth = 2 * k * 9;
      g.stroke(lake);
    }
    g.restore();
    g.strokeStyle = css(p.lake);
    g.lineWidth = min(2.4);
    g.stroke(lake);
  }
  g.stroke(new Path2D(YAHARA));

  const line = (d: string, color: RGB, w: number) => {
    g.strokeStyle = css(color);
    g.lineWidth = w;
    g.stroke(new Path2D(d));
  };
  line(STREETS, mix(p.paper, p.ink, 0.3), min(0.7));
  line(AVENUES, mix(p.paper, p.ink, 0.6), min(1.5));
  g.fillStyle = css(p.paper);
  g.fill(new Path2D(CAMP_RANDALL));
  line(CAMP_RANDALL, p.ink, min(1.2));

  // the Capitol in elevation, simplified to what reads at this size: wings, drum, a gold dome and its statue
  const [cx, cy] = POINTS.capitol;
  g.save();
  g.translate(cx, cy);
  g.scale(CAP, CAP);
  const px = 1.1 / (s * CAP); // one map pixel at this scale, so the outline stays solid
  g.lineWidth = px;
  g.strokeStyle = css(p.ink);
  for (const [d, fill] of [
    ["M-64,0 V-24 H-24 V-34 H24 V-24 H64 V0 Z", p.card],
    ["M-66,-24 L-44,-33 L-22,-24 Z M22,-24 L44,-33 L66,-24 Z M-26,-34 L0,-44 L26,-34 Z", p.card],
    ["M-19,-44 V-64 H19 V-44 Z M-15,-64 V-71 H15 V-64 Z", p.card],
    ["M-15,-71 C-15,-95 -7,-110 0,-114 C7,-110 15,-95 15,-71 Z", p.gold],
    ["M-4,-114 V-123 H4 V-114 Z", p.card],
  ] as const) {
    const shape = new Path2D(d);
    g.fillStyle = css(fill);
    g.fill(shape);
    g.stroke(shape);
  }
  line("M0,-123 V-132", p.gold, px);
  line("M-70,0 H70", p.ink, px);
  g.restore();
}

export function PixelMap({ className = "", onDone }: { className?: string; onDone?: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let timer = 0;
    let revealed = false; // after the first wave, redraws (on resize) appear at once
    let wakeRaf = 0;
    let onMove = (_e: PointerEvent) => {};

    const draw = () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(wakeRaf);
      wakeRaf = 0;
      clearInterval(timer);
      const box = canvas.parentElement!.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const cell = box.width < 768 ? 5 : 6;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cols = Math.ceil(box.width / cell);
      const rows = Math.ceil(box.height / cell);
      const s = Math.max(cols / VIEW.w, rows / VIEW.h) * (box.width < 768 ? 1.25 : 1.15); // a little closer in, so the Capitol clears the sign
      // center on the Capitol where the frame allows, so phones keep it in view
      const [px, py] = POINTS.capitol;
      const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
      const vx = clamp(px, VIEW.x + cols / s / 2, VIEW.x + VIEW.w - cols / s / 2);
      // and set it high, so the title below doesn't cover it
      const vy = clamp(py + (rows / s) * 0.2, VIEW.y + rows / s / 2, VIEW.y + VIEW.h - rows / s / 2);
      const toCol = (x: number) => cols / 2 + (x - vx) * s;
      const toRow = (y: number) => rows / 2 + (y - vy) * s;

      const off = document.createElement("canvas");
      off.width = cols;
      off.height = rows;
      const g = off.getContext("2d", { willReadFrequently: true })!;
      g.setTransform(s, 0, 0, s, cols / 2 - vx * s, rows / 2 - vy * s);
      const p = palette();
      paint(g, s, p);
      const data = g.getImageData(0, 0, cols, rows).data;

      // Snap each pixel to the palette after an ordered-dither nudge, so in-between shades become patterns
      const n = cols * rows;
      const idx = new Uint8Array(n);
      const fills = p.colors.map(css);
      for (let i = 0; i < n; i++) {
        const x = i % cols, y = (i / cols) | 0;
        const t = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * SPREAD;
        let best = 0, bestD = Infinity;
        for (let c = 0; c < p.colors.length; c++) {
          const [r, gg, b] = p.colors[c];
          const d = (data[i * 4] + t - r) ** 2 + (data[i * 4 + 1] + t - gg) ** 2 + (data[i * 4 + 2] + t - b) ** 2;
          if (d < bestD) (bestD = d), (best = c);
        }
        // bare paper gets a faint dot grid, like graph paper
        idx[i] = best === 0 && x % 4 === 0 && y % 4 === 0 ? 1 : best;
      }

      const cs = cell * dpr;
      const gap = Math.max(1, Math.round(dpr * 0.75));
      canvas.width = cols * cs;
      canvas.height = rows * cs;
      canvas.style.width = `${cols * cell}px`;
      canvas.style.height = `${rows * cell}px`;
      const ccol = toCol(px), crow = toRow(py);
      // the exit dive zooms the container, aimed at the dome (the canvas is centered in it)
      canvas.parentElement!.style.transformOrigin =
        `${(box.width - cols * cell) / 2 + ccol * cell}px ${(box.height - rows * cell) / 2 + (crow - 60 * CAP * s) * cell}px`;
      const heat = new Float32Array(n); // the pointer's wake: 1 under it, cooling to 0
      const put = (i: number, fill: string) => {
        ctx.fillStyle = fill;
        ctx.fillRect((i % cols) * cs, ((i / cols) | 0) * cs, cs - gap, cs - gap);
      };
      const glint = () => {
        // a few water pixels catch the light at a time
        const water: number[] = [];
        for (let i = 0; i < n; i++) if (p.WATER.has(idx[i])) water.push(i);
        if (still || !water.length) return;
        timer = window.setInterval(() => {
          for (let k = 0; k < 3; k++) {
            const i = water[(Math.random() * water.length) | 0];
            if (heat[i]) continue;
            put(i, css(p.card));
            setTimeout(() => heat[i] || put(i, fills[idx[i]]), 450);
          }
        }, 90);
      };
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // The wake: cells near the pointer become characters in their own color, thick under it, thinning as they cool
      ctx.font = `bold ${Math.round(cs * 1.3)}px ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const hot = new Set<number>();
      const gold = css(p.gold);
      let last = 0;
      const cool = (now: number) => {
        const dt = (now - last) / TRAIL;
        last = now;
        for (const i of hot) {
          const x = (i % cols) * cs, y = ((i / cols) | 0) * cs;
          ctx.clearRect(x, y, cs, cs);
          heat[i] = Math.max(0, heat[i] - dt);
          if (!heat[i]) {
            hot.delete(i);
            if (idx[i]) put(i, fills[idx[i]]);
            continue;
          }
          ctx.fillStyle = heat[i] > 0.85 ? gold : fills[idx[i] || 1];
          ctx.fillText(GLYPHS[Math.ceil(heat[i] * (GLYPHS.length - 1))], x + cs / 2, y + cs / 2);
        }
        wakeRaf = hot.size ? requestAnimationFrame(cool) : 0;
      };
      const warm = (cx: number, cy: number) => {
        for (let y = Math.max(0, Math.floor(cy - REACH)); y <= Math.min(rows - 1, cy + REACH); y++)
          for (let x = Math.max(0, Math.floor(cx - REACH)); x <= Math.min(cols - 1, cx + REACH); x++) {
            const h = 1 - Math.hypot(x - cx, y - cy) / REACH;
            if (h <= 0) continue;
            const i = y * cols + x;
            heat[i] = Math.max(heat[i], h);
            hot.add(i);
          }
      };
      let prev: [number, number] | null = null;
      onMove = (e) => {
        if (still || !revealed) return;
        const r = canvas.getBoundingClientRect(); // scales with the exit dive's zoom too
        const cx = ((e.clientX - r.left) / r.width) * cols, cy = ((e.clientY - r.top) / r.height) * rows;
        // fill in between events, so a fast flick leaves an unbroken wake
        const [px0, py0] = prev ?? [cx, cy];
        const steps = Math.max(1, Math.ceil(Math.hypot(cx - px0, cy - py0) / (REACH / 2)));
        for (let k = 1; k <= steps; k++) warm(px0 + ((cx - px0) * k) / steps, py0 + ((cy - py0) * k) / steps);
        prev = [cx, cy];
        if (!wakeRaf) {
          last = performance.now();
          wakeRaf = requestAnimationFrame(cool);
        }
      };

      if (still || revealed) {
        for (let i = 0; i < n; i++) if (idx[i]) put(i, fills[idx[i]]);
        revealed = true;
        glint();
        done.current?.();
        return;
      }

      // The wave: distance from the Capitol plus a dither jitter; the Capitol itself builds up from its base, last
      const delay = new Float32Array(n);
      const far = Math.hypot(Math.max(ccol, cols - ccol), Math.max(crow, rows - crow));
      const capTop = crow - 132 * CAP * s, capL = ccol - 70 * CAP * s, capR = ccol + 70 * CAP * s;
      for (let i = 0; i < n; i++) {
        const x = i % cols, y = (i / cols) | 0;
        const jitter = (BAYER[(y & 3) * 4 + (x & 3)] / 16) * 220;
        delay[i] = idx[i] > 1 && x >= capL && x <= capR && y >= capTop && y <= crow + 1
          ? WAVE * 0.75 + ((crow - y) / (crow - capTop)) * 350
          : (Math.hypot(x - ccol, y - crow) / far) * WAVE + jitter;
      }
      const order = Array.from({ length: n }, (_, i) => i).filter((i) => idx[i]).sort((a, b) => delay[a] - delay[b]);
      let next = 0;
      let lit: number[] = [];
      const start = performance.now();
      const frame = (now: number) => {
        const t = now - start;
        lit = lit.filter((i) => (t - delay[i] < FLASH ? true : (put(i, fills[idx[i]]), false)));
        while (next < order.length && delay[order[next]] <= t) {
          put(order[next], gold);
          lit.push(order[next++]);
        }
        if (next < order.length || lit.length) raf = requestAnimationFrame(frame);
        else {
          revealed = true;
          glint();
          done.current?.();
        }
      };
      raf = requestAnimationFrame(frame);
    };

    let pending = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(draw);
    });
    ro.observe(canvas.parentElement!);
    const move = (e: PointerEvent) => onMove(e);
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener("pointermove", move);
      cancelAnimationFrame(raf);
      cancelAnimationFrame(wakeRaf);
      cancelAnimationFrame(pending);
      clearInterval(timer);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 ${className}`} />;
}
