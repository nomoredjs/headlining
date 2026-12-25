"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { AXIS_LABELS, TIERS, TRAJECTORIES, getTier } from "@/lib/scoring";
import { AXES, type RankedArtist, type Trajectory } from "@/lib/types";
import { TierBadge, TrajectoryBadge, ink } from "../Badges";
import { matches } from "../site/search";
import { Disclaimer } from "./Disclaimer";
import { Methodology } from "./Methodology";
import { DEFAULT_SORT, firstDirection, sortArtists, type Sort, type SortKey } from "./sort";

const GRID = "lg:grid-cols-[36px_minmax(0,1fr)_56px_repeat(9,50px)]";

const COLUMNS: { key: SortKey; label: string; full: string }[] = [
  { key: "name", label: "Artist", full: "Artist" },
  { key: "overall", label: "OVR", full: "Overall" },
  ...AXES.map((axis) => ({ key: axis, label: AXIS_LABELS[axis].short, full: AXIS_LABELS[axis].full })),
  { key: "djmag", label: "DJM", full: "DJ Mag 2025" },
];

const TRAJECTORY_KEYS = Object.keys(TRAJECTORIES) as Trajectory[];

const toggled = <T,>(list: T[], item: T) =>
  list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

export function Leaderboard({ artists, highlightSlug, embedded = false }: {
  artists: RankedArtist[];
  highlightSlug?: string;
  embedded?: boolean;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [tiers, setTiers] = useState<string[]>([]);
  const [trajectories, setTrajectories] = useState<Trajectory[]>([]);
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT);

  const filtered = artists.filter((a) =>
    matches(a, query) &&
    (!tiers.length || tiers.includes(getTier(a.score.overall).label)) &&
    (!trajectories.length || (a.score.trajectory !== null && trajectories.includes(a.score.trajectory))));
  const rows = sortArtists(filtered, sort);
  const filtering = query.trim() !== "" || tiers.length > 0 || trajectories.length > 0;

  const sortBy = (key: SortKey) =>
    setSort((s) => s.key === key
      ? { key, dir: s.dir === "asc" ? "desc" : "asc" }
      : { key, dir: firstDirection(key) });
  const clear = () => { setQuery(""); setTiers([]); setTrajectories([]); };

  const Heading = embedded ? "h2" : "h1";

  return (
    <section aria-labelledby={`${id}-title`}>
      <Heading id={`${id}-title`} className="text-xl font-bold tracking-tight sm:text-2xl">
        Global Artist Rankings
      </Heading>
      <p className="mb-4 mt-1 font-mono text-[11px] text-muted">
        {artists.length} artists · scored across {AXES.length} axes · weighted overall
      </p>

      <Disclaimer />

      <div className="mb-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <input
            type="search"
            aria-label="Filter by name, genre or origin"
            placeholder="name, genre or origin"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-9 min-w-0 flex-1 rounded-md border border-border-light bg-surface px-3 font-mono text-base placeholder:text-xs placeholder:text-muted focus:border-accent focus:outline-none sm:max-w-xs sm:text-xs"
          />
          <select
            aria-label="Sort by"
            value={sort.key}
            onChange={(e) => {
              const key = e.target.value as SortKey;
              setSort({ key, dir: firstDirection(key) });
            }}
            className="h-9 shrink-0 rounded-md border border-border-light bg-surface px-2 font-mono text-xs text-text lg:hidden"
          >
            {COLUMNS.map((c) => <option key={c.key} value={c.key}>{c.full}</option>)}
          </select>
          <div className="flex h-5 basis-full items-center gap-3 font-mono text-[11px] text-muted sm:basis-auto">
            <span role="status">
              {filtering ? `${rows.length} of ${artists.length} artists` : `All ${artists.length} artists`}
            </span>
            {filtering && (
              <button type="button" onClick={clear} className="py-1 text-accent-soft underline underline-offset-2">
                clear filters
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-2 lg:flex-row lg:justify-between">
          <div role="group" aria-label="Filter by tier" className="flex flex-wrap gap-1.5">
            {TIERS.map((t, i) => (
              <Chip
                key={t.label}
                color={t.color}
                pressed={tiers.includes(t.label)}
                onClick={() => setTiers((list) => toggled(list, t.label))}
              >
                {t.label}
                <span className="font-normal opacity-80">
                  {i === TIERS.length - 1 ? `<${TIERS[i - 1].min}` : `${t.min}+`}
                </span>
              </Chip>
            ))}
          </div>
          <div role="group" aria-label="Filter by trajectory" className="flex flex-wrap gap-1.5">
            {TRAJECTORY_KEYS.map((key) => (
              <Chip
                key={key}
                color={TRAJECTORIES[key].color}
                filled
                pressed={trajectories.includes(key)}
                onClick={() => setTrajectories((list) => toggled(list, key))}
              >
                <span aria-hidden>{TRAJECTORIES[key].icon}</span>
                {key}
              </Chip>
            ))}
          </div>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-lg border border-border bg-surface px-4 py-12 text-center">
          <p className="font-bold">No artists match these filters</p>
          {filtering && (
            <button
              type="button"
              onClick={clear}
              className="mt-4 rounded-md border border-border-light px-4 py-2 font-mono text-xs hover:bg-surface-hover"
            >
              Show all {artists.length}
            </button>
          )}
        </div>
      ) : (
        <div role="table" aria-labelledby={`${id}-title`} aria-rowcount={rows.length + 1}>
          <div
            role="rowgroup"
            className={`sticky z-10 hidden border-b border-border-light bg-bg lg:block ${
              embedded ? "top-[calc(var(--header-h)+var(--subnav-h))]" : "top-[var(--header-h)]"
            }`}
          >
            <div role="row" className={`grid gap-1 border-l-[3px] border-transparent px-3 font-mono text-[11px] text-muted ${GRID}`}>
              <span role="columnheader" className="self-center text-center">
                <span aria-hidden>#</span>
                <span className="sr-only">Overall rank</span>
              </span>
              {COLUMNS.map((c) => (
                <SortHeader key={c.key} column={c} sort={sort} onSort={() => sortBy(c.key)} />
              ))}
            </div>
          </div>
          <div role="rowgroup" className="border-t border-border lg:border-t-0">
            {rows.map((a) => <Row key={a.slug} artist={a} highlight={a.slug === highlightSlug} />)}
          </div>
        </div>
      )}

      <Methodology artists={artists} />
    </section>
  );
}

function Chip({ color, pressed, filled, onClick, children }: {
  color: string;
  pressed: boolean;
  filled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded border px-2 font-mono text-[10px] font-bold tracking-[0.05em] transition-colors hover:brightness-125"
      style={pressed
        ? { color: "#0A0A0A", background: ink(color), borderColor: ink(color) }
        : { color: ink(color), background: filled ? `${color}1A` : undefined, borderColor: filled ? "transparent" : `${color}55` }}
    >
      {children}
    </button>
  );
}

function SortHeader({ column, sort, onSort }: {
  column: (typeof COLUMNS)[number];
  sort: Sort;
  onSort: () => void;
}) {
  const active = sort.key === column.key;
  return (
    <span
      role="columnheader"
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
      className={column.key === "name" ? "text-left" : "text-center"}
    >
      <button
        type="button"
        onClick={onSort}
        title={`Sort by ${column.full}`}
        aria-label={column.full}
        className={`relative py-2.5 uppercase tracking-wide hover:text-text ${
          column.key === "name" ? "" : "w-full"
        } ${active ? "font-bold text-accent" : ""}`}
      >
        {column.label}
        {active && (
          <span aria-hidden className="absolute text-[9px] leading-4">{sort.dir === "asc" ? "▲" : "▼"}</span>
        )}
      </button>
    </span>
  );
}

function Row({ artist: a, highlight }: { artist: RankedArtist; highlight: boolean }) {
  const [open, setOpen] = useState(false);
  // Profiles carry hundreds of gigs, so load one ahead on intent and not every row on scroll.
  const [near, setNear] = useState(false);
  const { score } = a;
  const tier = getTier(score.overall);
  const djmag = a.djmag_2025_position;
  const about = [a.origin, a.genres.join(", ")].filter(Boolean).join(" · ");

  return (
    <div
      role="row"
      className={`relative grid grid-cols-[28px_minmax(0,1fr)_40px] items-center gap-x-2 gap-y-2.5 border-b border-l-[3px] border-b-border px-2 py-3 transition-colors hover:bg-surface-hover lg:gap-1 lg:px-3 lg:py-2.5 ${GRID} ${
        highlight ? "border-l-accent bg-accent/10" : "border-l-transparent odd:bg-surface"
      }`}
    >
      <span
        role="cell"
        className="self-start text-center text-sm font-bold leading-6 text-muted lg:self-center"
        style={a.rank <= 3 ? { color: ink(tier.color) } : undefined}
      >
        {a.rank}
      </span>

      <div role="cell" className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link
            href={`/artist/${a.slug}`}
            prefetch={near ? null : false}
            onMouseEnter={() => setNear(true)}
            onFocus={() => setNear(true)}
            // Stretched over the row, so a click anywhere follows a real link.
            className={`text-[15px] font-bold leading-6 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent-soft lg:text-sm lg:leading-5 ${
              highlight ? "text-accent" : ""
            }`}
          >
            {a.name}
          </Link>
          <span className="flex gap-1.5">
            <TierBadge overall={score.overall} />
            <TrajectoryBadge trajectory={score.trajectory} />
          </span>
        </div>
        <p className="mt-0.5 truncate font-mono text-[11px] text-muted">
          {djmag !== null && <span className="text-text lg:hidden">DJ Mag #{djmag} · </span>}
          {about}
        </p>
        {score.note && <p className="mt-0.5 hidden text-xs leading-snug text-[#B0B0B0] lg:block">{score.note}</p>}
      </div>

      <span
        role="cell"
        className="self-start text-center text-xl font-bold leading-6 lg:self-center lg:text-lg"
        style={{ color: ink(tier.color) }}
      >
        {score.overall}
      </span>

      <div role="none" className="col-span-3 grid grid-cols-8 gap-1 lg:contents">
        {AXES.map((axis) => <AxisCell key={axis} label={AXIS_LABELS[axis].short} value={score[axis]} />)}
      </div>

      <span
        role="cell"
        className={`hidden text-center font-mono text-xs lg:block ${
          djmag === null ? "text-muted" : djmag <= 10 ? "font-bold text-yellow" : djmag <= 30 ? "text-text" : "text-muted"
        }`}
      >
        {djmag === null ? <><span aria-hidden>—</span><span className="sr-only">Not ranked</span></> : `#${djmag}`}
      </span>

      {score.note && (
        <div role="cell" className="col-span-3 flex items-start gap-1 lg:hidden">
          <p className={`min-w-0 flex-1 text-xs leading-5 text-[#B0B0B0] ${open ? "" : "truncate"}`}>{score.note}</p>
          <button
            type="button"
            aria-expanded={open}
            aria-label={`Full note on ${a.name}`}
            onClick={() => setOpen(!open)}
            className="relative z-[1] -my-2.5 -mr-1 flex h-10 w-10 shrink-0 items-center justify-center text-muted"
          >
            <svg
              width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5"
              className={open ? "rotate-180" : ""} aria-hidden
            >
              <path d="m2 4 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}

function AxisCell({ label, value }: { label: string; value: number }) {
  const color = value >= 92 ? "#FF3D00" : value >= 85 ? "#FF6B3D" : "#888888";
  return (
    <div role="cell" className="relative text-center font-mono lg:flex lg:h-8 lg:items-center lg:justify-center">
      <span
        aria-hidden
        className="absolute inset-x-[15%] bottom-0 hidden rounded-t-sm lg:block"
        style={{ height: `${value}%`, background: `${color}${value >= 85 ? "2B" : "1C"}` }}
      />
      <span className="relative text-xs font-semibold tabular-nums" style={{ color: value >= 85 ? color : "#A0A0A0" }}>
        {value}
      </span>
      <span aria-hidden className="mx-0.5 mt-0.5 block h-[3px] overflow-hidden rounded-full bg-border lg:hidden">
        <span className="block h-full rounded-full" style={{ width: `${value}%`, background: color }} />
      </span>
      <span className="mt-0.5 block text-[10px] text-muted lg:sr-only">{label}</span>
    </div>
  );
}
