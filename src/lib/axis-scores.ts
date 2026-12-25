import { normalizeCity } from "./cities";
import { continentOf, continentOfOrigin } from "./geo";
import { AXES, type Artist, type Axis, type Gig, type Release, type Trajectory } from "./types";

// Turns an artist's gigs, releases and audience numbers into axis scores.
//
// Every axis is lo + (hi - lo) * x, where x is a weighted mix of 0..1 signals that each rise
// smoothly with one input. The constants are shared by all artists and were tuned until the
// results broadly agreed with the hand scores in data/seed/artists.json.

export type AxisScores = Record<Axis, number>;
export type ScoreGig = Pick<Gig, "date" | "venue_name" | "venue_city" | "venue_country" | "event_name" |
  "billing_position" | "gig_type" | "co_artists">;
export type ScoreRelease = Pick<Release, "release_year" | "label" | "collaborators" | "chart_positions">;
export type ScoreArtist = Pick<Artist, "name" | "origin" | "instagram_followers" | "spotify_monthly_listeners" | "total_streams">;

export interface ScoringContext {
  /** YYYY-MM-DD. Gigs after this date don't count yet. */
  today: string;
  venueScore: (name: string, city: string | null) => number;
  festivalScore: (name: string) => number;
  /** Overall of a tracked artist, or null for anyone else. */
  ratingOf: (name: string) => number | null;
}

// ---- Reference lookups ----

export const DEFAULT_VENUE_SCORE = 50;
export const DEFAULT_FESTIVAL_SCORE = 60;

export const fold = (s: string): string =>
  s.normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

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

// ---- Inputs ----

export interface AxisInputs {
  gigs: number;
  festivalGigs: number;
  festivalsPerYear: number;
  festivalCredibility: number;
  /** null when no festival has a known billing position. */
  festivalHeadlinerPct: number | null;
  /** Share of the last two years' festivals that fall in the last 12 months. 0.5 is flat. */
  festivalMomentum: number;
  clubGigs: number;
  clubCredibility: number;
  clubVenues: number;
  /** Venue-years with 3+ club nights. */
  residencies: number;
  countries: number;
  continents: number;
  countryEntropy: number;
  awayPct: number;
  lineups: number;
  coArtists: number;
  b2bs: number;
  collaborators: number;
  /** Average overall of tracked co-artists. null when none are tracked. */
  coArtistRating: number | null;
  releases: number;
  releasesPerYear: number;
  chartingReleases: number;
  releaseLabels: number;
  instagram: number | null;
  spotify: number | null;
  totalStreams: number | null;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const distinct = (xs: (string | null | undefined)[]) => new Set(xs.flatMap((x) => (x ? [fold(x)] : []))).size;

export const yearsBefore = (date: string, years: number): string => `${Number(date.slice(0, 4)) - years}${date.slice(4)}`;

function counts(xs: string[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const x of xs) out.set(x, (out.get(x) ?? 0) + 1);
  return out;
}

function entropy(xs: string[]): number {
  return [...counts(xs).values()].reduce((h, n) => h - (n / xs.length) * Math.log(n / xs.length), 0);
}

export function collectInputs(artist: ScoreArtist, allGigs: ScoreGig[], releases: ScoreRelease[], ctx: ScoringContext): AxisInputs {
  const gigs = allGigs.filter((g) => g.date <= ctx.today);
  const [y1, y2, y3] = [1, 2, 3].map((n) => yearsBefore(ctx.today, n));

  const festivals = gigs.filter((g) => g.gig_type === "festival");
  const billed = festivals.filter((g) => g.billing_position);
  const lastYear = festivals.filter((g) => g.date > y1).length;
  const yearBefore = festivals.filter((g) => g.date > y2 && g.date <= y1).length;

  const clubs = gigs.filter((g) => g.gig_type === "club");
  const nights = counts(clubs.map((g) => `${fold(g.venue_name)}|${g.date.slice(0, 4)}`));

  const countries = gigs.flatMap((g) => (g.venue_country ? [g.venue_country] : []));
  const continents = countries.flatMap((c) => continentOf(c) ?? []);
  const home = continentOfOrigin(artist.origin) ??
    [...counts(continents)].sort((a, b) => b[1] - a[1])[0]?.[0];

  const self = fold(artist.name);
  const names = new Map(gigs.flatMap((g) => g.co_artists).map((n) => [fold(n), n] as const));
  names.delete(self);
  const ratings = [...names.values()].flatMap((n) => ctx.ratingOf(n) ?? []);

  const firstRecentYear = Number(ctx.today.slice(0, 4)) - 2;
  return {
    gigs: gigs.length,
    festivalGigs: festivals.length,
    festivalsPerYear: festivals.filter((g) => g.date > y3).length / 3,
    festivalCredibility: mean(festivals.map((g) => ctx.festivalScore(g.event_name ?? g.venue_name))),
    festivalHeadlinerPct: billed.length ? billed.filter((g) => g.billing_position === "headliner").length / billed.length : null,
    festivalMomentum: (lastYear + 2) / (lastYear + yearBefore + 4),
    clubGigs: clubs.length,
    clubCredibility: mean(clubs.map((g) => ctx.venueScore(g.venue_name, g.venue_city))),
    clubVenues: distinct(clubs.map((g) => g.venue_name)),
    residencies: [...nights.values()].filter((n) => n >= 3).length,
    countries: distinct(countries),
    continents: new Set(continents).size,
    countryEntropy: entropy(countries),
    awayPct: continents.length ? continents.filter((c) => c !== home).length / continents.length : 0,
    lineups: gigs.filter((g) => g.co_artists.length).length,
    coArtists: names.size,
    b2bs: gigs.filter((g) => g.billing_position === "b2b" || /\bb2b\b/i.test(g.event_name ?? "")).length,
    collaborators: distinct(releases.flatMap((r) => r.collaborators)),
    coArtistRating: ratings.length ? mean(ratings) : null,
    releases: releases.length,
    releasesPerYear: releases.filter((r) => (r.release_year ?? 0) >= firstRecentYear).length / 3,
    chartingReleases: releases.filter((r) => Object.keys(r.chart_positions ?? {}).length).length,
    releaseLabels: distinct(releases.map((r) => r.label)),
    instagram: artist.instagram_followers,
    spotify: artist.spotify_monthly_listeners,
    totalStreams: artist.total_streams,
  };
}

// ---- Axis curves ----

/** 0 at 0, approaching 1. Reaches 63% at k and 86% at 2k. */
const rise = (x: number, k: number) => 1 - Math.exp(-x / k);
const span = (x: number, lo: number, hi: number) => lo + (hi - lo) * x;
/** Straight line in log10(x), easing into the 0 and 100 limits instead of cutting off. */
const logLine = (x: number, at: number, score: number, perTenfold: number) => {
  const y = score + perTenfold * Math.log10(Math.max(x, 1) / at);
  return y > 90 ? 100 - 10 * Math.exp((90 - y) / 10) : Math.max(0, y);
};

type ComputedAxis = Exclude<Axis, "scene_authority">;
interface Curve {
  /** How much evidence there is, in the unit the axis counts. */
  evidence: (i: AxisInputs) => number;
  /** Below this the axis isn't computed at all. */
  enough: number;
  /** Evidence at which the computed value and the hand score count equally. */
  half: number;
  score: (i: AxisInputs) => number;
}

export const CURVES: Record<ComputedAxis, Curve> = {
  festival: {
    evidence: (i) => i.festivalGigs, enough: 5, half: 40,
    score: (i) => span(
      0.35 * rise(i.festivalsPerYear, 12) + 0.2 * rise(i.festivalGigs, 60) +
      0.25 * (i.festivalCredibility / 100) + 0.1 * (i.festivalHeadlinerPct ?? 0.5) + 0.1 * i.festivalMomentum, 55, 105),
  },
  club: {
    evidence: (i) => i.clubGigs, enough: 10, half: 150,
    score: (i) => span(
      0.35 * rise(i.clubGigs, 200) + 0.3 * (i.clubCredibility / 100) +
      0.2 * rise(i.residencies, 4) + 0.15 * rise(i.clubVenues, 120), 55, 105),
  },
  social: {
    evidence: (i) => (i.instagram ? 1 : 0) + (i.spotify ? 1 : 0), enough: 1, half: 1,
    score: (i) => {
      const ig = i.instagram && logLine(i.instagram, 700_000, 82, 26);
      const spotify = i.spotify && logLine(i.spotify, 500_000, 72, 16);
      return ig && spotify ? 0.7 * ig + 0.3 * spotify : ig || spotify || 0;
    },
  },
  streaming: {
    evidence: (i) => (i.spotify ? 1 : 0), enough: 1, half: 0,
    score: (i) => logLine(i.spotify ?? 0, 2_000_000, 72, 28.6),
  },
  releases: {
    evidence: (i) => i.releases, enough: 5, half: 20,
    score: (i) => span(
      0.4 * rise(i.releases, 40) + 0.2 * rise(i.releasesPerYear, 5) +
      0.25 * rise(i.chartingReleases, 8) + 0.15 * rise(i.releaseLabels, 8), 60, 95),
  },
  geographic: {
    evidence: (i) => i.gigs, enough: 20, half: 50,
    score: (i) => span(
      0.45 * rise(i.countries, 25) + 0.15 * (i.continents / 6) +
      0.25 * rise(i.countryEntropy, 2) + 0.15 * i.awayPct, 60, 100),
  },
  connectivity: {
    evidence: (i) => i.lineups, enough: 10, half: 60,
    score: (i) => span(
      0.5 * rise(i.coArtists, 400) + 0.15 * rise(i.collaborators, 15) + 0.1 * rise(i.b2bs, 5) +
      0.25 * ((i.coArtistRating ?? 70) / 100), 60, 100),
  },
};

export interface AxisResult { scores: Partial<AxisScores>; sources: Partial<Record<Axis, "seed" | "computed">> }

/**
 * Songkick lists far fewer club nights in Berlin or Ibiza than shows in the US, so a low count
 * can be a gap in the data rather than in the career. Each computed axis is therefore mixed with
 * the hand score, weighted n / (n + half) by evidence. Always pass the original hand scores as
 * `seed`, never the last computed row, or repeated runs would walk away from them.
 */
export function scoreAxes(inputs: AxisInputs, seed: Partial<AxisScores>): AxisResult {
  const out: AxisResult = { scores: {}, sources: {} };
  for (const axis of AXES) {
    const prior = seed[axis] ?? null;
    const curve = axis === "scene_authority" ? null : CURVES[axis];
    const n = curve?.evidence(inputs) ?? 0;
    if (curve && n >= curve.enough) {
      const weight = prior === null ? 1 : n / (n + curve.half);
      const value = weight * curve.score(inputs) + (1 - weight) * (prior ?? 0);
      out.scores[axis] = Math.round(Math.min(100, Math.max(0, value)));
      out.sources[axis] = "computed";
    } else if (prior !== null) {
      out.scores[axis] = prior;
      out.sources[axis] = "seed";
    }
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
