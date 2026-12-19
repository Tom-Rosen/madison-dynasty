// Builds components/madison-map.ts: SVG path data for the login map, from OpenStreetMap (© OpenStreetMap
// contributors, ODbL). One-off: rerun only to change the frame or the features.
//   node scripts/build-map.mjs
// Downloads lakes, the Yahara, streets, parks and landmarks around the Capitol from the Overpass API, projects them
// to a 1000 × 750 frame (about 9 m per unit, north up, Capitol at 500,400), simplifies and writes path strings.
import { writeFile } from "node:fs/promises";

const CAPITOL = { lat: 43.07476, lon: -89.38419 };
const M_PER_UNIT = 9;
const ORIGIN = { x: 500, y: 400 };
const FRAME = { s: 43.045, w: -89.445, n: 43.105, e: -89.325 };

const queries = {
  lakes: `relation["natural"="water"]["name"~"^Lake (Mendota|Monona|Wingra)$"](42.98,-89.55,43.20,-89.25);
          way["waterway"="river"]["name"="Yahara River"](43.05,-89.40,43.11,-89.33);`,
  streets: `way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|pedestrian)$"](${FRAME.s},${FRAME.w},${FRAME.n},${FRAME.e});`,
  marks: `way["building"]["name"="Wisconsin State Capitol"](43.07,-89.39,43.08,-89.38);
          way["leisure"="stadium"]["name"~"Camp Randall"](43.06,-89.42,43.08,-89.40);
          way["leisure"="park"]["name"~"^(Tenney Park|James Madison Park|Olbrich Park|Brittingham Park|Law Park|Orton Park|Burrows Park)$"](43.04,-89.45,43.12,-89.31);
          way["name"="Lakeshore Nature Preserve"](43.07,-89.44,43.10,-89.40);
          relation["name"="University of Wisconsin Arboretum"](43.03,-89.45,43.07,-89.39);`,
};

async function overpass(body, tries = 4) {
  const res = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "map-build-script" },
    body: "data=" + encodeURIComponent(`[out:json][timeout:120];(${body});out geom;`),
  });
  // Overpass sheds load with 429/502/504; wait and retry
  if (!res.ok && tries > 1 && [429, 502, 503, 504].includes(res.status)) {
    await new Promise((r) => setTimeout(r, 15000));
    return overpass(body, tries - 1);
  }
  if (!res.ok) throw new Error(`Overpass ${res.status}`);
  return (await res.json()).elements;
}

const cos = Math.cos((CAPITOL.lat * Math.PI) / 180);
const project = ({ lat, lon }) => [
  ORIGIN.x + ((lon - CAPITOL.lon) * cos * 111320) / M_PER_UNIT,
  ORIGIN.y - ((lat - CAPITOL.lat) * 110540) / M_PER_UNIT,
];

/** Douglas–Peucker */
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  let max = 0, at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const d = dx || dy ? Math.abs(dy * x - dx * y + b[0] * a[1] - b[1] * a[0]) / Math.hypot(dx, dy) : Math.hypot(x - a[0], y - a[1]);
    if (d > max) (max = d), (at = i);
  }
  return max <= tol ? [a, b] : [...simplify(pts.slice(0, at + 1), tol).slice(0, -1), ...simplify(pts.slice(at), tol)];
}

const f = (n) => Math.round(n * 10) / 10;
const line = (pts, close) => "M" + pts.map(([x, y]) => `${f(x)},${f(y)}`).join("L") + (close ? "Z" : "");

/** Joins a relation's member ways into closed rings (ways come in any order and direction). */
function rings(members) {
  const parts = members.filter((m) => m.geometry).map((m) => m.geometry.map(project));
  const out = [];
  while (parts.length) {
    let ring = parts.shift();
    const same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.01;
    for (let grew = true; grew && !same(ring[0], ring[ring.length - 1]); ) {
      grew = false;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i], end = ring[ring.length - 1];
        if (same(p[0], end)) ring = [...ring, ...p.slice(1)];
        else if (same(p[p.length - 1], end)) ring = [...ring, ...[...p].reverse().slice(1)];
        else continue;
        parts.splice(i, 1);
        grew = true;
        break;
      }
    }
    out.push(ring);
  }
  return out;
}

const inFrame = (pts, pad = 60) => pts.some(([x, y]) => x > -pad && x < 1000 + pad && y > -pad && y < 750 + pad);

const lakes = await overpass(queries.lakes);
const streets = await overpass(queries.streets);
const marks = await overpass(queries.marks);

const lake = (name) =>
  rings(lakes.find((e) => e.type === "relation" && e.tags.name === name).members)
    .map((r) => line(simplify(r, 0.6), true))
    .join("");
const yahara = lakes.filter((e) => e.type === "way").map((w) => line(simplify(w.geometry.map(project), 0.5))).join("");

const ways = (pred, tol) =>
  streets
    .filter(pred)
    .map((w) => simplify(w.geometry.map(project), tol))
    .filter((p) => inFrame(p))
    .map((p) => line(p))
    .join("");
const major = (w) => /^(motorway|trunk|primary|secondary)$/.test(w.tags.highway);
const stateSt = (w) => w.tags.name === "State Street";

const shape = (e) => (e.type === "relation" ? rings(e.members) : [e.geometry.map(project)]).map((r) => line(simplify(r, 0.5), true)).join("");
const capitol = marks.find((e) => e.tags?.name === "Wisconsin State Capitol");
const parks = marks.filter((e) => e.tags?.leisure === "park" || e.tags?.leisure === "nature_reserve" || /Preserve|Arboretum/.test(e.tags?.name ?? ""));

const at = (lat, lon) => project({ lat, lon }).map(f);
const out = {
  MENDOTA: lake("Lake Mendota"),
  MONONA: lake("Lake Monona"),
  WINGRA: lake("Lake Wingra"),
  YAHARA: yahara,
  STREETS: ways((w) => !major(w) && !stateSt(w) && w.tags.highway !== "pedestrian", 0.5),
  AVENUES: ways((w) => major(w) && !stateSt(w), 0.5),
  STATE_ST: ways(stateSt, 0.5),
  PARKS: parks.map(shape).join(""),
  CAMP_RANDALL: shape(marks.find((e) => /Camp Randall/.test(e.tags?.name ?? ""))),
  CAPITOL_FOOTPRINT: shape(capitol),
};
// Points for labels and drawn landmarks (lat/lon from OSM, projected)
const points = {
  capitol: at(CAPITOL.lat, CAPITOL.lon),
  bascom: at(43.07535, -89.40405),
  campRandall: at(43.06997, -89.41268),
  mononaTerrace: at(43.07155, -89.38024),
  picnicPoint: at(43.0889, -89.4153),
  tenney: at(43.0925, -89.3685),
  arboretum: at(43.0505, -89.4215),
};

const src =
  "// Generated by scripts/build-map.mjs from OpenStreetMap data (© OpenStreetMap contributors, ODbL). Do not edit by hand.\n" +
  "// Frame: 1000 × 750 units, about 9 m per unit, north up, the Capitol at 500,400.\n" +
  Object.entries(out).map(([k, v]) => `export const ${k} = ${JSON.stringify(v)};`).join("\n") +
  `\nexport const POINTS = ${JSON.stringify(points)} as const;\n`;
await writeFile("components/madison-map.ts", src);
console.log(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length])), points);
