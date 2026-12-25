"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatDate, formatRange, plural } from "@/lib/format";
import { RESIDENCY_MIN, cityStats, type CityStat, type GigRow, type Place } from "@/lib/stats";
import { BILLING_INK } from "./badges";
import { Choices, Heading } from "./ui";
import { MAP_H, MAP_W, loadLand, project, viewFor } from "./worldAtlas";

const REGIONS = {
  World: { x: 0, y: 0, w: MAP_W, h: MAP_H },
  Europe: viewFor([-12, 34, 42, 62]),
  "N America": viewFor([-128, 12, -62, 55]),
  "S America": viewFor([-85, -56, -32, 14]),
  "Asia-Pacific": viewFor([60, -47, 180, 48]),
};
type Region = keyof typeof REGIONS;
const REGION_NAMES = Object.keys(REGIONS) as Region[];

const COLORS = { residency: "#AA00FF", major: "#FFD600", other: "#FF3D00" };
const colorOf = (c: CityStat) => (c.residency ? COLORS.residency : c.major ? COLORS.major : COLORS.other);
const VENUES_SHOWN = 5;

interface Dot { city: CityStat; x: number; y: number; r: number }
type Box = [left: number, top: number, right: number, bottom: number];
interface Label { id: number; text: string; x: number; y: number }

/** Labels the biggest cities that fit, biggest first. Coordinates and sizes in screen pixels. */
function placeLabels(dots: Dot[], width: number, height: number, max: number): Label[] {
  const labels: Label[] = [];
  const boxes: Box[] = [];
  const free = (b: Box) => !boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
  for (const { city, x, y, r } of dots.slice(0, max * 2)) {
    if (labels.length === max) break;
    const text = `${city.city} (${city.count})`;
    const half = (text.length * 6.7) / 2;
    const dot: Box = [x - r, y - r, x + r, y + r];
    if (!free(dot)) continue;
    for (const baseline of [y - r - 7, y + r + 15]) {
      const box: Box = [x - half, baseline - 11, x + half, baseline + 4];
      if (box[0] < 4 || box[2] > width - 4 || box[1] < 4 || box[3] > height - 4 || !free(box)) continue;
      boxes.push(box, dot);
      labels.push({ id: city.id, text, x, y: baseline });
      break;
    }
  }
  return labels;
}

function CityDetail({ city, today }: { city: CityStat; today: string }) {
  const more = city.venues.length - VENUES_SHOWN;
  return (
    <>
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-[15px] font-bold">{city.city}</div>
          <div className="font-mono text-[11px] text-muted">
            {city.country}{city.venues.length > 1 && ` · ${city.venues.length} venues`}
          </div>
        </div>
        <div className="flex h-10 min-w-10 items-center justify-center rounded-full bg-accent-glow px-2 text-base font-bold text-accent-soft">
          {city.count}x
        </div>
      </div>
      <ul className="flex flex-col gap-1.5">
        {city.venues.slice(0, VENUES_SHOWN).map((v) => (
          <li
            key={v.name}
            className={`rounded-md border-l-[3px] bg-surface px-2.5 py-1.5 ${v.residency ? "border-purple" : "border-border-light"}`}
          >
            <div className="truncate text-xs font-bold">{v.name}</div>
            <div className="flex flex-wrap gap-x-2 font-mono text-[11px] text-muted">
              <span className={v.to >= today ? "text-green" : ""}>
                {v.count > 1 && `${v.count}x · `}{v.from === v.to ? formatDate(v.from) : formatRange(v.from, v.to, true)}
              </span>
              {v.residency ? <span className={BILLING_INK.resident}>Residency</span>
                : v.billing && <span className={`capitalize ${BILLING_INK[v.billing]}`}>{v.billing}</span>}
            </div>
          </li>
        ))}
      </ul>
      {more > 0 && <p className="mt-2 font-mono text-[11px] text-muted">+{more} more {more === 1 ? "venue" : "venues"}</p>}
    </>
  );
}

export function WorldMap({ rows, places, today }: { rows: GigRow[]; places: Place[]; today: string }) {
  const [period, setPeriod] = useState("career");
  const [region, setRegion] = useState<Region>("World");
  const [activeId, setActiveId] = useState<number | null>(null);
  const [land, setLand] = useState("");
  const [width, setWidth] = useState(MAP_W);
  const frame = useRef<HTMLDivElement>(null);
  const tooltip = useRef<HTMLDivElement>(null);
  const dotRefs = useRef(new Map<number, SVGGElement>());

  useEffect(() => {
    let live = true;
    // Without outlines the dots still work, so a failed load only logs.
    loadLand().then((d) => live && setLand(d), (err) => console.error(err));
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(frame.current!);
    return () => {
      live = false;
      observer.disconnect();
    };
  }, []);

  const periods = useMemo(() => {
    const years = [...new Set(rows.filter((r) => r.date < today).map((r) => r.date.slice(0, 4)))].slice(0, 3);
    return [
      { value: "career", label: "Career" },
      ...years.map((y) => ({ value: y, label: y })),
      ...(rows.some((r) => r.date >= today) ? [{ value: "upcoming", label: "Upcoming", tone: "green" as const }] : []),
    ];
  }, [rows, today]);

  const all = useMemo(() => cityStats(
    rows.filter((r) => period === "upcoming" ? r.date >= today : r.date < today && (period === "career" || r.date.startsWith(period))),
    places,
  ), [rows, places, period, today]);
  const located = useMemo(() => all.filter((c) => c.lat !== null && c.lng !== null), [all]);

  const compactMap = width < 640;
  const view = REGIONS[region];
  const height = (width * MAP_H) / MAP_W;
  const dots = useMemo(() => {
    const px = width / view.w;
    return located.map((city): Dot => {
      const [x, y] = project(city.lat!, city.lng!);
      const r = compactMap ? 2.4 + 1.1 * Math.sqrt(city.count - 1) : 3.2 + 1.7 * Math.sqrt(city.count - 1);
      // Rounded because Math.tan differs in the last digits between Node and browsers.
      const [cx, cy, cr] = [(x - view.x) * px, (y - view.y) * px, Math.min(r, compactMap ? 11 : 17)].map((n) => Math.round(n * 10) / 10);
      return { city, x: cx, y: cy, r: cr };
    }).filter((d) => d.x > -5 && d.x < width + 5 && d.y > -5 && d.y < height + 5);
  }, [located, view, width, height, compactMap]);
  const labels = useMemo(() => placeLabels(dots, width, height, compactMap ? 4 : 9), [dots, width, height, compactMap]);

  const active = dots.find((d) => d.city.id === activeId) ?? null;
  const regionHasDots = (name: Region) => {
    const v = REGIONS[name];
    return located.some((c) => {
      const [x, y] = project(c.lat!, c.lng!);
      return x > v.x && x < v.x + v.w && y > v.y && y < v.y + v.h;
    });
  };

  useLayoutEffect(() => {
    const el = tooltip.current;
    if (!el || !active || !frame.current) return;
    const box = frame.current.getBoundingClientRect();
    const right = active.x + active.r + 14;
    const fits = right + el.offsetWidth <= box.width;
    el.style.left = `${fits ? right : active.x - active.r - 14 - el.offsetWidth}px`;
    const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 0;
    const lowest = window.innerHeight - box.top - el.offsetHeight - 8;
    const highest = header * 2 - box.top + 8;
    el.style.top = `${Math.max(Math.min(active.y - el.offsetHeight / 2, lowest), highest)}px`;
  }, [active]);

  // Nearest dot within reach, so small ones are easy to hit with a mouse or a thumb.
  const nearest = (e: React.PointerEvent | React.MouseEvent, reach: number): number | null => {
    const box = frame.current!.getBoundingClientRect();
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    let best: number | null = null;
    let bestDistance = reach;
    for (const d of dots) {
      const distance = Math.hypot(d.x - x, d.y - y) - d.r;
      if (distance < bestDistance) {
        best = d.city.id;
        bestDistance = distance;
      }
    }
    return best;
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return setActiveId(null);
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step || !dots.length) return;
    e.preventDefault();
    const at = dots.findIndex((d) => d.city.id === activeId);
    const next = dots[(at + step + dots.length) % dots.length].city.id;
    setActiveId(next);
    dotRefs.current.get(next)?.focus();
  };

  const tabStop = active?.city.id ?? dots[0]?.city.id;
  const missing = all.length - located.length;

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Heading className="">Global footprint</Heading>
        <Choices label="Period" options={periods} value={period} onChange={(p) => { setPeriod(p); setActiveId(null); }} />
      </div>
      <div
        ref={frame}
        className="relative w-full rounded-xl bg-surface ring-1 ring-inset ring-border"
        style={{ aspectRatio: `${MAP_W} / ${MAP_H}` }}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`} role="group"
          aria-label={`World map with ${plural(dots.length, "city", "cities")}. Arrow keys move between cities, most played first.`}
          className="absolute inset-0 h-full w-full touch-manipulation overflow-hidden rounded-xl"
          style={{ cursor: active ? "pointer" : undefined }}
          onPointerMove={(e) => { if (e.pointerType === "mouse") setActiveId(nearest(e, 10)); }}
          onPointerLeave={(e) => { if (e.pointerType === "mouse") setActiveId(null); }}
          onClick={(e) => setActiveId(nearest(e, 22))}
          onKeyDown={onKeyDown}
        >
          <g transform={`scale(${width / view.w}) translate(${-view.x} ${-view.y})`} aria-hidden>
            {[-30, 0, 30, 60].map((lat) => {
              const y = project(lat, 0)[1];
              return <line key={lat} x1={0} x2={MAP_W} y1={y} y2={y} stroke="#1C1C1C" vectorEffect="non-scaling-stroke" />;
            })}
            <path d={land} fill="#1D1D1D" stroke="#3A3A3A" strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
          </g>
          {dots.map(({ city, x, y, r }) => {
            const on = city.id === activeId;
            const color = colorOf(city);
            return (
              <g
                key={city.id} role="button" tabIndex={city.id === tabStop ? 0 : -1} className="outline-none"
                ref={(el) => { if (el) dotRefs.current.set(city.id, el); else dotRefs.current.delete(city.id); }}
                aria-label={`${city.city}${city.country ? `, ${city.country}` : ""}: ${plural(city.count, "show")}`}
                onFocus={() => setActiveId(city.id)} onBlur={() => setActiveId(null)}
              >
                {on && <circle cx={x} cy={y} r={r + 6} fill={color} fillOpacity={0.25} stroke="#F5F5F5" strokeWidth={1.5} />}
                <circle cx={x} cy={y} r={r} fill={color} fillOpacity={on ? 1 : 0.8} stroke="#111111" strokeWidth={1} />
              </g>
            );
          })}
          <g aria-hidden className="pointer-events-none font-mono" fontSize={11} textAnchor="middle">
            {labels.map((l) => (
              <text
                key={l.id} x={l.x} y={l.y} fill={l.id === activeId ? "#F5F5F5" : "#C4C4C4"}
                stroke="#111111" strokeWidth={3} paintOrder="stroke"
              >
                {l.text}
              </text>
            ))}
          </g>
        </svg>
        {active && !compactMap && (
          <div
            ref={tooltip}
            className="pointer-events-none absolute z-50 w-[290px] rounded-[10px] border border-border-light bg-bg/95 p-3.5 shadow-2xl"
          >
            <CityDetail city={active.city} today={today} />
          </div>
        )}
        {!located.length && (
          <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted">
            No mapped shows for this period.
          </p>
        )}
      </div>
      {compactMap && active && (
        <div className="mt-2 rounded-[10px] border border-border-light p-3.5" role="status">
          <CityDetail city={active.city} today={today} />
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <ul className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-muted">
          {[
            [COLORS.residency, `Residency (${RESIDENCY_MIN}+ shows at a venue in a year)`],
            [COLORS.major, "Arena or stadium"],
            [COLORS.other, "Festival or club"],
          ].filter(([color]) => located.some((c) => colorOf(c) === color)).map(([color, label]) => (
            <li key={label} className="flex items-center gap-1.5">
              <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: color }} />{label}
            </li>
          ))}
        </ul>
        <Choices
          label="Region" value={region} onChange={(r) => { setRegion(r); setActiveId(null); }}
          options={REGION_NAMES.filter((r) => r === "World" || r === region || regionHasDots(r)).map((r) => ({ value: r, label: r }))}
        />
      </div>
      <p className="mt-2 font-mono text-[11px] text-muted">
        {compactMap && !active && "Tap a city for its venues. "}
        {plural(all.length, "city", "cities")}, dots sized by number of shows.
        {missing > 0 && ` ${missing} without coordinates not shown.`}
      </p>
    </section>
  );
}
