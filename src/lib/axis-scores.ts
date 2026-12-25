import { fold, type B2bPartner } from "./b2b";
import { normalizeCity } from "./cities";
import { continentOf, continentOfOrigin } from "./geo";
import type { Artist, Axis, AxisSource, Gig, Release, Trajectory } from "./types";
import { AXES } from "./types";

// Turns an artist's gigs, releases and audience numbers into axis scores.
//
// An axis is a weighted mix of signals. Each signal is expressed as how far the artist sits from
// the average reference artist, so signals in different units can be mixed. The mix is then put
// on the spec's 0-100 scale: the reference artists' computed scores get the same average and
// spread as the hand scores in data/seed/artists.json (see calibrate).
// Every artist goes through the same formula. A hand score never pulls on an artist's own
// computed axis; it only stands in where there is no data. Scene Authority is the exception,
// see authority.ts.
//
// Shows count less the older they are, because the rating says where an artist is now. How fast
// they fade depends on the axis: see HALF_LIFE.

export type AxisScores = Record<Axis, number>;
export type ScoreGig = Pick<Gig, "date" | "venue_name" | "venue_city" | "venue_country" | "event_name" |
  "gig_type" | "lineup_position" | "lineup_size" | "co_artists">;
export type ScoreRelease = Pick<Release, "release_type" | "release_year" | "label" | "collaborators" |
  "chart_positions" | "awards" | "certifications">;
export type ScoreArtist = Pick<Artist, "name" | "origin" | "instagram_followers" | "soundcloud_followers" |
  "spotify_monthly_listeners" | "total_streams"> & { songkick_followers: number | null; b2bs: B2bPartner[] };

export interface ScoringContext {
  /** YYYY-MM-DD. Gigs after this date don't count yet. */
  today: string;
  /** null for a venue nobody has rated. */
  venueScore: (name: string, city: string | null) => number | null;
  festivalScore: (name: string) => number | null;
  /** Folded names of every artist in the database. */
  tracked: Set<string>;
}

// ---- Reference lookups ----

export const DEFAULT_VENUE_SCORE = 50;
export const DEFAULT_FESTIVAL_SCORE = 60;

export { fold };

const sameCity = (a: string, b: string) => {
  const [x, y] = [a, b].map((c) => ` ${fold(normalizeCity(c))} `);
  return x.includes(y) || y.includes(x);
};

/**
 * Finds the reference entry whose name appears as whole words in the text, so "EDC Las Vegas
 * 2025" finds "EDC". The longest name wins. If both sides have a city, the cities must agree:
 * Amnesia in Milan isn't Amnesia in Ibiza.
 */
export function referenceLookup(entries: { name: string; score: number; city?: string | null }[]) {
  const index = entries.map((e) => ({ ...e, key: ` ${fold(e.name)} ` })).sort((a, b) => b.key.length - a.key.length);
  return (text: string, city: string | null = null): number | null => {
    const hay = ` ${fold(text)} `;
    return index.find((e) => hay.includes(e.key) && (!e.city || !city || sameCity(e.city, city)))?.score ?? null;
  };
}

// ---- Helpers ----

const YEAR_MS = 365.25 * 864e5;
/** Years after which a show counts half. Festival standing is this season's news; a map or a network takes a career. */
export const HALF_LIFE = { festival: 3, residency: 3, club: 6, geographic: 6, connectivity: 6 };
export const fade = (date: string, today: string, halfLife: number): number =>
  0.5 ** ((Date.parse(today) - Date.parse(date)) / YEAR_MS / halfLife);

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);
const distinct = (xs: (string | null | undefined)[]) => new Set(xs.flatMap((x) => (x ? [fold(x)] : []))).size;

export const yearsBefore = (date: string, years: number): string => `${Number(date.slice(0, 4)) - years}${date.slice(4)}`;

/**
 * How long an artist has been off the road. Anyone with a show in the last 12 months or one
 * coming up is active, however few they play: the source misses club nights, so a low count
 * says little but none at all does. No gigs on record is missing data, not inactivity.
 */
export function idleness(gigs: { date: string }[], today: string): number {
  const last = gigs.map((g) => g.date).sort().at(-1);
  if (!last || last > yearsBefore(today, 1)) return 0;
  return Math.min(1, (Date.parse(today) - Date.parse(last)) / (2 * YEAR_MS));
}

/** Everyone else on a bill. "A b2b B" is two people. */
export const billmates = (g: Pick<Gig, "co_artists">, self: string): string[] =>
  [...new Set(g.co_artists.flatMap((n) => n.split(/\s+b2b\s+/i)).map(fold))].filter((n) => n && n !== self);

/** Fades a set known only by its year. Without a year it counts as one half-life old. */
export const fadeYear = (year: number | null, today: string, halfLife: number): number =>
  (year === null ? 0.5 : Math.min(1, fade(`${year}-07-01`, today, halfLife)));

/** Sharing a club night says far more than sharing a festival with 300 others. */
export const closeness = (others: number): number => 10 / (others + 10);

/** 0 for an ordinary room or festival, 1 for the very best. */
const prestige = (score: number) => Math.max(0, (score - 45) / 50);

/** Weighted average, starting from a typical value so that one night can't decide it. */
function steadyMean(values: { value: number; weight: number }[], typical: number, start = 3): number {
  return (sum(values.map((v) => v.value * v.weight)) + typical * start) / (sum(values.map((v) => v.weight)) + start);
}

const tally = (entries: [string, number][]): number[] => {
  const out = new Map<string, number>();
  for (const [key, n] of entries) out.set(key, (out.get(key) ?? 0) + n);
  return [...out.values()];
};
/** Counts keys, each worth up to 1: once is a visit, repeatedly is a presence. */
const presence = (weights: number[], k: number) => sum(weights.map((w) => 1 - Math.exp(-w / k)));

// ---- Signals ----

export type Signals = Record<string, number | null>;

const FORMULA = {
  // How often, at what level, and how high up. Songkick orders a lineup by popularity, not by
  // billing, so this is the artist's standing among the acts there rather than their slot.
  festival: { appearances: 0.5, standing: 0.5 },
  // Berghain, fabric or DC10 regulars rank by the rooms, not by the number of nights.
  club: { rooms: 0.5, nights: 0.25, residencies: 0.25 },
  // The spec sets this axis by Instagram first and Spotify second.
  social: { instagram: 0.5, spotify: 0.2, songkick: 0.15, soundcloud: 0.15 },
  releases: { catalogue: 0.4, albums: 0.35, recognition: 0.15, recent: 0.1 },
  geographic: { countries: 0.7, continents: 0.1, spread: 0.1, away: 0.1 },
  connectivity: { tracked: 0.45, others: 0.25, b2bs: 0.15, collaborators: 0.15 },
} as const;
export type MeasuredAxis = keyof typeof FORMULA;
export const MEASURED = Object.keys(FORMULA) as MeasuredAxis[];

export interface ArtistSignals {
  axes: Record<MeasuredAxis, Signals | null>;
  spotify: number | null;
  totalStreams: number | null;
  /** Past shows on record. */
  shows: number;
  idle: number;
}

/** null for an axis means there isn't enough data to say anything. */
export function collectSignals(artist: ScoreArtist, allGigs: ScoreGig[], releases: ScoreRelease[], ctx: ScoringContext): ArtistSignals {
  const { today } = ctx;
  const gigs = allGigs.filter((g) => g.date <= today);
  const self = fold(artist.name);

  const festivals = gigs.filter((g) => g.gig_type === "festival")
    .map((g) => ({ ...g, weight: fade(g.date, today, HALF_LIFE.festival) }));
  const festival: Signals = {
    appearances: Math.log1p(sum(festivals.map((g) =>
      g.weight * prestige(ctx.festivalScore(g.event_name ?? g.venue_name) ?? DEFAULT_FESTIVAL_SCORE)))),
    standing: steadyMean(festivals.flatMap((g) => (g.lineup_position && (g.lineup_size ?? 0) >= 10
      ? [{ value: 1 - Math.log(g.lineup_position) / Math.log(g.lineup_size!), weight: g.weight }] : [])), 0.5),
  };

  const seasonOf = (g: ScoreGig) => `${fold(g.venue_name)}|${g.date.slice(0, 4)}`;
  const clubGigs = gigs.filter((g) => g.gig_type === "club");
  const seasons = new Map<string, number>();
  for (const g of clubGigs) seasons.set(seasonOf(g), (seasons.get(seasonOf(g)) ?? 0) + 1);
  const clubs = clubGigs.map((g) => ({ g, score: ctx.venueScore(g.venue_name, g.venue_city) }));
  const club: Signals = {
    // Unrated rooms are left out: not knowing a room isn't knowing it's poor.
    rooms: steadyMean(clubs.flatMap(({ g, score }) => (score === null ? [] :
      [{ value: score, weight: fade(g.date, today, HALF_LIFE.club) }])), 60),
    nights: Math.log1p(sum(clubs.map(({ g, score }) =>
      fade(g.date, today, HALF_LIFE.club) * prestige(score ?? DEFAULT_VENUE_SCORE)))),
    // Three or more nights in one room in a year. Every night of the season counts.
    residencies: Math.log1p(sum(clubs.map(({ g, score }) => (seasons.get(seasonOf(g))! < 3 ? 0 :
      fade(g.date, today, HALF_LIFE.residency) * prestige(score ?? DEFAULT_VENUE_SCORE))))),
  };

  const places = gigs.flatMap((g): [string, number][] =>
    (g.venue_country ? [[g.venue_country, fade(g.date, today, HALF_LIFE.geographic)]] : []));
  const byCountry = tally(places);
  const placed = sum(byCountry);
  const continents = places.flatMap(([c, w]): [string, number][] => {
    const continent = continentOf(c);
    return continent ? [[continent, w]] : [];
  });
  const home = continentOfOrigin(artist.origin);
  const geographic: Signals = {
    countries: presence(byCountry, 0.5),
    continents: presence(tally(continents), 2),
    spread: -sum(byCountry.map((w) => (w / placed) * Math.log(w / placed))),
    away: home && continents.length ? sum(continents.map(([c, w]) => (c === home ? 0 : w))) / sum(continents.map(([, w]) => w)) : null,
  };

  const lineups = gigs.filter((g) => g.co_artists.length);
  const met = new Map<string, number>();
  for (const g of lineups) {
    const others = billmates(g, self);
    const weight = fade(g.date, today, HALF_LIFE.connectivity) * closeness(others.length);
    for (const n of others) met.set(n, (met.get(n) ?? 0) + weight);
  }
  const connectivity: Signals = {
    // As a share, so that adding artists to the database doesn't raise everyone.
    tracked: presence([...met].flatMap(([n, w]) => (ctx.tracked.has(n) ? [w] : [])), 1) / Math.max(1, ctx.tracked.size - 1),
    others: Math.log1p(presence([...met.values()], 1)),
    // By partner, so that a summer of shows with one friend doesn't outweigh a circle of them.
    b2bs: Math.log1p(sum(artist.b2bs.map((p) => fadeYear(p.sets[0].year, today, HALF_LIFE.connectivity)))),
    collaborators: Math.log1p(distinct(releases.flatMap((r) => r.collaborators))),
  };

  const own = releases.filter((r) => r.release_type !== "remix");
  const firstRecentYear = Number(today.slice(0, 4)) - 2;
  const release: Signals = {
    catalogue: Math.log1p(own.length),
    albums: Math.log1p(own.filter((r) => r.release_type === "album" || r.release_type === "ep").length),
    recognition: Math.log1p(releases.filter((r) =>
      Object.keys(r.chart_positions ?? {}).length || r.awards?.length || r.certifications?.length).length),
    recent: Math.log1p(own.filter((r) => (r.release_year ?? 0) >= firstRecentYear).length),
  };

  const log = (n: number | null) => (n ? Math.log10(n) : null);
  const social: Signals = {
    instagram: log(artist.instagram_followers),
    songkick: log(artist.songkick_followers), soundcloud: log(artist.soundcloud_followers),
    spotify: log(artist.spotify_monthly_listeners),
  };
  return {
    axes: {
      festival: festivals.length >= 5 ? festival : null,
      club: clubGigs.length >= 10 ? club : null,
      social: Object.values(social).some((v) => v !== null) ? social : null,
      releases: releases.length >= 5 ? release : null,
      geographic: gigs.length >= 20 ? geographic : null,
      connectivity: lineups.length >= 10 ? connectivity : null,
    },
    spotify: artist.spotify_monthly_listeners,
    totalStreams: artist.total_streams,
    shows: gigs.length,
    idle: idleness(allGigs, today),
  };
}

// ---- Scale ----

export interface Spread { mean: number; sd: number }
export interface AxisScale { signals: Record<string, Spread>; mix: Spread; score: Spread }

export const spreadOf = (xs: number[]): Spread => {
  const m = mean(xs);
  return { mean: m, sd: Math.sqrt(mean(xs.map((x) => (x - m) ** 2))) || 1 };
};

/** Weighted average of the signals that exist, in standard deviations from the reference average. */
export function mixSignals(signals: Signals, weights: Record<string, number>, spreads: Record<string, Spread>): number {
  let [total, weight] = [0, 0];
  for (const [name, w] of Object.entries(weights)) {
    const value = signals[name];
    if (value === null || value === undefined) continue;
    total += w * (value - spreads[name].mean) / spreads[name].sd;
    weight += w;
  }
  return weight ? total / weight : 0;
}

/** Scores ease into 100 instead of cutting off, and nobody with data drops below 30. */
const ease = (y: number) => Math.max(30, y > 92 ? 100 - 8 * Math.exp((92 - y) / 8) : y);
export const toScale = (mix: number, { mix: from, score: to }: Pick<AxisScale, "mix" | "score">): number =>
  ease(to.mean + ((mix - from.mean) / from.sd) * to.sd);

/** Learns a scale from artists with both signals and a hand score. */
export function calibrate(refs: { signals: Signals; score: number }[], weights: Record<string, number>): AxisScale {
  const signals = Object.fromEntries(Object.keys(weights).map((name) =>
    [name, spreadOf(refs.flatMap((r) => r.signals[name] ?? []))]));
  return {
    signals,
    mix: spreadOf(refs.map((r) => mixSignals(r.signals, weights, signals))),
    score: spreadOf(refs.map((r) => r.score)),
  };
}

export type Calibration = Record<MeasuredAxis, AxisScale>;

export const calibrateAxes = (refs: { signals: ArtistSignals; hand: AxisScores }[]): Calibration =>
  Object.fromEntries(MEASURED.map((axis) => [axis, calibrate(refs.flatMap(({ signals, hand }) =>
    (signals.axes[axis] ? [{ signals: signals.axes[axis], score: hand[axis] }] : [])), FORMULA[axis])])) as Calibration;

/** Straight line in log10(x), easing into the 0 and 100 limits instead of cutting off. */
const logLine = (x: number, at: number, score: number, perTenfold: number) => {
  const y = score + perTenfold * Math.log10(Math.max(x, 1) / at);
  return y > 90 ? 100 - 10 * Math.exp((90 - y) / 10) : Math.max(0, y);
};

/** The spec gives streaming real benchmarks: 52 under 1M listeners, 72 at 1-4M, 85 at 4-8M, 92 from 8M. */
export function streamingScore(spotify: number, totalStreams: number | null): number {
  const listeners = logLine(spotify, 2_000_000, 72, 28.6);
  return totalStreams ? 0.7 * listeners + 0.3 * logLine(totalStreams, 500_000_000, 74, 25) : listeners;
}

// ---- Scores ----

/** The axes that live shows earn, and the most an inactive artist loses on each. */
const LIVE_AXES: Axis[] = ["festival", "club", "geographic", "connectivity"];
const IDLE_PENALTY = 30;
/**
 * With fewer shows on record than this, the source has missed most of the career: Keinemusik's
 * members are mostly listed one by one. The live axes then lean on the hand score, or a typical
 * one, for the missing part.
 */
const FULL_RECORD = 100;

export interface AxisResult { scores: Partial<AxisScores>; sources: Partial<Record<Axis, AxisSource>> }

/** Data first. Without data, the hand score, and without that, a typical one. */
export function scoreAxes(
  signals: ArtistSignals, scales: Calibration, hand: Partial<AxisScores>, typical: Partial<AxisScores> = {},
): AxisResult {
  const out: AxisResult = { scores: {}, sources: {} };
  for (const axis of AXES) {
    let value: number | undefined;
    let source: AxisSource = "computed";
    if (axis === "streaming") {
      if (signals.spotify) value = streamingScore(signals.spotify, signals.totalStreams);
    } else if (axis !== "scene_authority") {
      const own = signals.axes[axis];
      if (own) value = toScale(mixSignals(own, FORMULA[axis], scales[axis].signals), scales[axis]);
    }
    const stand = hand[axis] ?? typical[axis];
    if (value !== undefined && stand !== undefined && LIVE_AXES.includes(axis)) {
      const known = Math.min(1, signals.shows / FULL_RECORD);
      value = known * value + (1 - known) * stand;
    }
    if (value === undefined) [value, source] = hand[axis] !== undefined ? [hand[axis], "seed"] : [typical[axis], "typical"];
    if (value === undefined) continue;
    const lost = LIVE_AXES.includes(axis) ? IDLE_PENALTY * signals.idle : 0;
    out.scores[axis] = Math.round(Math.max(0, value - lost));
    out.sources[axis] = source;
  }
  return out;
}

// ---- Trajectory ----

export interface ScoreHistoryRow { scored_at: string; overall: number; source: string | null }

/**
 * Badge from the change in overall against the newest computed row at least 12 months old, or
 * the current badge if there is none. Hand-scored rows don't count: that gap would measure the
 * change of method, not the artist. Growth outranks LEGACY, as in the hand-assigned badges.
 * A fall of 2+ has no badge in the spec, so it gets none.
 */
export function nextTrajectory(
  now: { overall: number; scene_authority: number; yearsActive: number },
  history: ScoreHistoryRow[], today: string, current: Trajectory | null,
): Trajectory | null {
  const cutoff = yearsBefore(today, 1);
  const then = history.filter((r) => r.source === "computed" && r.scored_at.slice(0, 10) <= cutoff)
    .sort((a, b) => Date.parse(b.scored_at) - Date.parse(a.scored_at))[0];
  if (!then) return current;
  const delta = now.overall - then.overall;
  if (delta >= 5) return "SURGING";
  if (delta >= 2) return "RISING";
  if (now.yearsActive >= 10 && now.scene_authority >= 85) return "LEGACY";
  return delta >= -1 ? "STEADY" : null;
}

export const sameAxes = (a: AxisScores, b: AxisScores): boolean => AXES.every((axis) => a[axis] === b[axis]);
