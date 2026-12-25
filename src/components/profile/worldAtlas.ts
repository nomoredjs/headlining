// Minimal TopoJSON decoder plus a Miller projection, so the map needs no D3.

export const MAP_W = 1000;
const NORTH = 84;
const SOUTH = -57; // cuts Antarctica, keeps Tierra del Fuego

const miller = (lat: number) => 1.25 * Math.log(Math.tan(Math.PI / 4 + (0.4 * lat * Math.PI) / 180));
const SCALE = MAP_W / (2 * Math.PI);

export const MAP_H = Math.round((miller(NORTH) - miller(SOUTH)) * SCALE);
export const project = (lat: number, lng: number): [number, number] => [
  ((lng + 180) / 360) * MAP_W,
  Number(((miller(NORTH) - miller(Math.min(lat, NORTH))) * SCALE).toFixed(3)),
];

export interface View { x: number; y: number; w: number; h: number }

/** The map-shaped window that fits the given bounds. */
export function viewFor([west, south, east, north]: [number, number, number, number]): View {
  const [x1, y1] = project(north, west);
  const [x2, y2] = project(south, east);
  const w = Math.max(x2 - x1, ((y2 - y1) * MAP_W) / MAP_H);
  const h = (w * MAP_H) / MAP_W;
  return {
    w, h,
    x: Math.min(Math.max((x1 + x2 - w) / 2, 0), MAP_W - w),
    y: Math.min(Math.max((y1 + y2 - h) / 2, 0), MAP_H - h),
  };
}

type Arcs = number[][] | number[][][];
interface Topology {
  transform: { scale: [number, number]; translate: [number, number] };
  arcs: [number, number][][];
  objects: { countries: { geometries: { type: string; arcs: Arcs; properties: { name: string } }[] } };
}

function toPath({ transform: { scale, translate }, arcs, objects }: Topology): string {
  const decoded = arcs.map((arc) => {
    let x = 0;
    let y = 0;
    return arc.map(([dx, dy]) => {
      x += dx;
      y += dy;
      return project(y * scale[1] + translate[1], x * scale[0] + translate[0]);
    });
  });
  const ring = (indexes: number[]) => {
    // Russia and Fiji cross the date line. Unwrap them past the map's edge and draw
    // a second copy one world over, instead of a line straight across the map.
    let shift = 0;
    let previous = NaN;
    const points = indexes.flatMap((i) => (i >= 0 ? decoded[i] : [...decoded[~i]].reverse())).map(([x, y]) => {
      if (x - previous > MAP_W / 2) shift -= MAP_W;
      else if (previous - x > MAP_W / 2) shift += MAP_W;
      previous = x;
      return [x + shift, y];
    });
    const draw = (offset: number) => `M${points.map(([x, y]) => `${(x + offset).toFixed(1)},${y.toFixed(1)}`).join("L")}Z`;
    const xs = points.map(([x]) => x);
    return draw(0) + (Math.max(...xs) > MAP_W ? draw(-MAP_W) : "") + (Math.min(...xs) < 0 ? draw(MAP_W) : "");
  };
  return objects.countries.geometries
    .filter((g) => g.properties.name !== "Antarctica")
    .flatMap((g) => (g.type === "Polygon" ? [g.arcs as number[][]] : (g.arcs as number[][][])))
    .flatMap((polygon) => polygon.map(ring))
    .join("");
}

let land: Promise<string> | undefined;

/** Country outlines as one SVG path, from Natural Earth 110m (world-atlas) in public/. */
export function loadLand(): Promise<string> {
  land ??= fetch("/world.json")
    .then((r) => {
      if (!r.ok) throw new Error(`world.json: ${r.status}`);
      return r.json();
    })
    .then(toPath);
  land.catch(() => { land = undefined; });
  return land;
}
