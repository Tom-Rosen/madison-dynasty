// The login opening: downtown Madison as an engraved map, drawn from OpenStreetMap data (components/madison-map.ts).
// Shorelines ink in and waterlines ripple out from them, the street grid spreads from the Capitol Square,
// and the Capitol rises last. Timing lives in globals.css (.isthmus); each piece sets its start with --t.
import type { CSSProperties, ReactNode } from "react";
import { AVENUES, CAMP_RANDALL, MENDOTA, MONONA, PARKS, POINTS, STATE_ST, STREETS, WINGRA, YAHARA } from "./madison-map";

const at = (ms: number, dur?: number) => ({ "--t": `${ms}ms`, ...(dur && { "--d": `${dur}ms` }) }) as CSSProperties;
const LAKES = [MENDOTA, MONONA, WINGRA];
const RINGS = [1, 2, 3, 4, 5, 6, 7]; // waterlines, counted out from the shore
const GAP = 6.5;

/** Every layer shares one frame (shifted 60 units west of the data's so campus gets room), so they stack exactly. "slice" keeps the frame covering the box, so the edge of the data never shows. */
function Layer({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <svg viewBox="-60 0 1000 750" preserveAspectRatio="xMidYMid slice" className={`absolute inset-0 h-full w-full ${className}`} aria-hidden>
      {children}
    </svg>
  );
}

export function Isthmus({ className = "" }: { className?: string }) {
  const [cx, cy] = POINTS.capitol;
  return (
    <div className={`isthmus ${className}`}>
      <Layer>
        <defs>
          {LAKES.map((d, i) => (
            <clipPath key={i} id={`lake-${i}`}>
              <path d={d} fillRule="evenodd" />
            </clipPath>
          ))}
        </defs>

        <path d={PARKS} fill="var(--color-field-soft)" stroke="var(--color-field)" strokeOpacity="0.35" strokeWidth="0.8" className="fade" style={at(100)} />

        {LAKES.map((d, i) => (
          <g key={d} clipPath={`url(#lake-${i})`}>
            <path d={d} fillRule="evenodd" fill="var(--color-lake-soft)" className="fade" style={at(0, 600)} />
            {/* Waterlines: shoreline strokes, widest first, each band leaving one thin line at its distance from shore */}
            {[...RINGS].reverse().map((k) => (
              <g key={k} className="fade" style={at(350 + k * 110)} fill="none" strokeLinejoin="round">
                <path d={d} stroke="var(--color-lake)" strokeOpacity={0.62 - k * 0.07} strokeWidth={2 * k * GAP + 1.3} />
                <path d={d} stroke="var(--color-lake-soft)" strokeWidth={2 * k * GAP - 1.3} />
              </g>
            ))}
          </g>
        ))}

        <g fill="none" stroke="var(--color-lake)" strokeLinejoin="round">
          {LAKES.map((d, i) => (
            <path key={d} d={d} strokeWidth="2.4" pathLength={1} className="draw" style={at(i * 150, 1500)} />
          ))}
          <path d={YAHARA} strokeWidth="2" strokeLinecap="round" pathLength={1} className="draw" style={at(600, 900)} />
        </g>
      </Layer>

      {/* The city spreads out from the Square */}
      <Layer className="spread">
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d={STREETS} stroke="var(--color-ink)" strokeOpacity="0.22" strokeWidth="0.7" />
          <path d={AVENUES} stroke="var(--color-ink)" strokeOpacity="0.5" strokeWidth="1.5" />
          <path d={STATE_ST} stroke="var(--color-brick)" strokeWidth="3.2" />
        </g>
        <path d={CAMP_RANDALL} fill="var(--color-paper)" stroke="var(--color-ink)" strokeOpacity="0.7" strokeWidth="1.2" />
        <MononaTerrace at={POINTS.mononaTerrace} />
        <Bascom at={POINTS.bascom} />
      </Layer>

      <Layer>
        {/* Ground line under the Capitol hides it until it rises */}
        <clipPath id="ground">
          <rect x="0" y="0" width="1000" height={cy + 1} />
        </clipPath>
        <g clipPath="url(#ground)">
          <g className="rise" style={at(950)}>
            <Capitol x={cx} y={cy} />
          </g>
        </g>

        <g className="fade font-display italic" fill="var(--color-lake)" style={at(1150)}>
          <text x="375" y="178" fontSize="30" letterSpacing="8" textAnchor="middle">Lake Mendota</text>
          <text x="600" y="528" fontSize="22" letterSpacing="4" textAnchor="middle" transform="rotate(-34 600 528)">Lake Monona</text>
          <text x="262" y="592" fontSize="15" letterSpacing="2" textAnchor="middle">Lake Wingra</text>
        </g>
        <g className="fade font-display italic" fontSize="14" style={at(1300)}>
          <Label at={POINTS.picnicPoint} dx={12} dy={6} anchor="start">Picnic Point</Label>
          <Label at={POINTS.campRandall} dx={-14} dy={38} anchor="start">Camp Randall</Label>
          <Label at={POINTS.bascom} dy={-16}>Bascom Hill</Label>
          <Label at={POINTS.tenney} dx={6} dy={-10} anchor="end">Tenney Park</Label>
          <Label at={POINTS.arboretum} dx={70} dy={22} tone="var(--color-field)">Arboretum</Label>
          <text x="330" y="430" fontSize="14" fill="var(--color-brick)" transform="rotate(10 330 430)" letterSpacing="1">State St.</text>
        </g>
      </Layer>
    </div>
  );
}

function Label({ at: [x, y], dx = 0, dy = 0, anchor = "middle", tone = "var(--color-ink)", children }: {
  at: readonly [number, number]; dx?: number; dy?: number; anchor?: "start" | "middle" | "end"; tone?: string; children: string;
}) {
  return (
    <text x={x + dx} y={y + dy} textAnchor={anchor} fill={tone} fillOpacity="0.8" stroke="var(--color-paper)" strokeWidth="3" paintOrder="stroke" letterSpacing="0.5">
      {children}
    </text>
  );
}

/** Monona Terrace: the half-round rooftop reaching out over the lake, ribs fanning from the shore. */
function MononaTerrace({ at: [x, y] }: { at: readonly [number, number] }) {
  const ribs = [30, 60, 90, 120, 150].map((a) => `M0,0 L${(9 * Math.cos((a * Math.PI) / 180)).toFixed(1)},${(9 * Math.sin((a * Math.PI) / 180)).toFixed(1)}`).join("");
  return (
    <g transform={`translate(${x} ${y}) rotate(-36)`} stroke="var(--color-ink)" strokeLinejoin="round">
      <path d="M-10,0 A10,10 0 0 0 10,0 Z" fill="var(--color-paper)" strokeWidth="1.1" />
      <path d={ribs} strokeWidth="0.5" />
    </g>
  );
}

/** Bascom Hall at the top of the hill: a small pedimented front. */
function Bascom({ at: [x, y] }: { at: readonly [number, number] }) {
  return (
    <g fill="var(--color-paper)" stroke="var(--color-ink)" strokeWidth="1" strokeLinejoin="round">
      <path d={`M${x - 9},${y} V${y - 7} H${x + 9} V${y} Z M${x - 10},${y - 7} L${x},${y - 12} L${x + 10},${y - 7} Z`} />
      <path d={`M${x - 5},${y - 1} V${y - 6} M${x - 1.7},${y - 1} V${y - 6} M${x + 1.7},${y - 1} V${y - 6} M${x + 5},${y - 1} V${y - 6}`} strokeWidth="0.6" />
    </g>
  );
}

/** The State Capitol in elevation, engraved: wings with pediments, the colonnaded drum, ribbed dome, lantern and Wisconsin. */
function Capitol({ x, y }: { x: number; y: number }) {
  const cols = (from: number, to: number, top: number, bottom: number, step: number) =>
    Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => `M${from + i * step},${top}V${bottom}`).join("");
  return (
    <g transform={`translate(${x} ${y})`} stroke="var(--color-ink)" strokeLinejoin="round" strokeLinecap="round">
      {/* wings and central block */}
      <path d="M-64,0 V-24 H-24 V-34 H24 V-24 H64 V0 Z" fill="var(--color-paper)" strokeWidth="1.4" />
      <path d="M-66,-24 L-44,-33 L-22,-24 Z M22,-24 L44,-33 L66,-24 Z M-26,-34 L0,-44 L26,-34 Z" fill="var(--color-paper)" strokeWidth="1.2" />
      <path d={cols(-58, -30, -21, -3, 4) + cols(30, 58, -21, -3, 4) + cols(-18, 18, -31, -3, 4.5)} strokeWidth="0.7" />
      {/* drum: colonnade and attic */}
      <path d="M-19,-44 V-64 H19 V-44 Z" fill="var(--color-paper)" strokeWidth="1.3" />
      <path d={cols(-15, 15, -61, -46, 3.75)} strokeWidth="0.7" />
      <path d="M-15,-64 V-71 H15 V-64 Z" fill="var(--color-paper)" strokeWidth="1.2" />
      {/* dome, ribs and shade on its east side */}
      <path d="M-15,-71 C-15,-95 -7,-110 0,-114 C7,-110 15,-95 15,-71 Z" fill="var(--color-paper)" strokeWidth="1.4" />
      <path d="M-7,-71 C-7,-92 -3,-106 0,-113 M7,-71 C7,-92 3,-106 0,-113" fill="none" strokeWidth="0.6" />
      <path d="M9,-74 V-90 M11.5,-74 V-86 M13.5,-74 V-81" fill="none" strokeWidth="0.5" strokeOpacity="0.7" />
      {/* lantern */}
      <path d="M-4,-114 V-123 H4 V-114 Z M-5.5,-123 H5.5" fill="var(--color-paper)" strokeWidth="1.1" />
      {/* Wisconsin, gilded */}
      <path d="M0,-123 V-132 M-3,-129 L3,-130.5" stroke="var(--color-gold)" strokeWidth="2" className="gild" style={at(1700)} />
      <path d="M-70,0 H70" strokeWidth="1.4" />
    </g>
  );
}
