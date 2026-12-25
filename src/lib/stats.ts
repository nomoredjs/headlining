import { normalizeCity } from "./cities";
import { formatMonth, formatRange, plural } from "./format";
import { continentOf } from "./geo";
import type { Artist, Billing, Gig, GigType, Release } from "./types";

// Every number on an artist page is worked out here, from plain rows, with no I/O.
// `today` is always passed in. Shows dated today or later count as announced, not played.

export const RESIDENCY_MIN = 3;
/** Above this many acts, sharing a bill says little about knowing each other. */
export const BIG_LINEUP = 40;

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const yearOf = (g: { date: string }) => Number(g.date.slice(0, 4));
const isTba = (venue: string) => /^tba\b/i.test(venue);
const uniq = <T>(items: (T | null | undefined)[]) => new Set(items.filter((x): x is T => x != null && x !== ""));

const cityKey = (g: Pick<Gig, "venue_city" | "venue_region" | "venue_country">) =>
  g.venue_city ? [normalizeCity(g.venue_city), g.venue_region ?? "", g.venue_country ?? ""].map(fold).join("|") : null;
const venueKey = (g: Gig) => (isTba(g.venue_name) ? null : `${fold(g.venue_name)}|${cityKey(g) ?? ""}`);

function groupBy<T>(items: T[], key: (item: T) => string | null): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    if (k === null) continue;
    const group = groups.get(k);
    if (group) group.push(item);
    else groups.set(k, [item]);
  }
  return groups;
}

/** "FVDED in the Park (Saturday Pass) with Dom Dolla 2026" to "FVDED in the Park" */
export function festivalName(event: string, artist = ""): string {
  let name = event.replace(/\s*\([^)]*\)/g, "").replace(/\s+(19|20)\d\d$/, "");
  if (artist && fold(name).endsWith(` with ${fold(artist)}`)) name = name.slice(0, -(artist.length + 6));
  return name.trim() || event;
}

export const splitByDate = (gigs: Gig[], today: string) => ({
  played: gigs.filter((g) => g.date < today),
  announced: gigs.filter((g) => g.date >= today),
});

// ── Residencies ──

export interface Residency {
  venue: string; city: string | null; year: number; nights: number; from: string; to: string; gigs: Gig[];
}

/**
 * Songkick sometimes files a whole season's bill under every date of the season. The same
 * three or more guests on three or more nights at one venue in a year is that, not a
 * residency, so only the first of those nights is kept.
 */
function withoutSeasonBills(gigs: Gig[]): Gig[] {
  const bills = groupBy(gigs, (g) => {
    const venue = venueKey(g);
    return venue && g.co_artists.length >= 3
      ? [yearOf(g), venue, ...g.co_artists.map(fold).sort()].join("|") : null;
  });
  const repeats = new Set([...bills.values()].filter((b) => b.length >= 3).flatMap((b) => b.slice(1)));
  return repeats.size ? gigs.filter((g) => !repeats.has(g)) : gigs;
}

/** Three or more shows at one venue in one calendar year, biggest first. Festival sites don't count. */
export function residencies(gigs: Gig[]): Residency[] {
  const groups = groupBy(withoutSeasonBills(gigs).filter((g) => g.gig_type !== "festival"), (g) => {
    const venue = venueKey(g);
    return venue && `${yearOf(g)}|${venue}`;
  });
  return [...groups.values()]
    .filter((g) => g.length >= RESIDENCY_MIN)
    .map((g) => {
      const dates = g.map((x) => x.date).sort();
      return {
        venue: g[0].venue_name,
        city: g[0].venue_city && normalizeCity(g[0].venue_city),
        year: yearOf(g[0]), nights: g.length, from: dates[0], to: dates[dates.length - 1], gigs: g,
      };
    })
    .sort((a, b) => b.nights - a.nights || b.year - a.year);
}

// ── Stat cards ──

export interface StatCard { label: string; value: string; sub: string; accent?: boolean }

const names = (list: string[]) => list.join(", ");

function festivalHighlights(festivals: Gig[], played: Gig[], artist: string): string[] {
  const times = new Map<string, number>();
  for (const g of played) {
    if (g.gig_type !== "festival" || !g.event_name) continue;
    const key = fold(festivalName(g.event_name, artist));
    times.set(key, (times.get(key) ?? 0) + 1);
  }
  const ranked = festivals
    .filter((g) => g.event_name)
    .map((g) => ({ name: festivalName(g.event_name!, artist), size: g.lineup_size ?? 0 }))
    .sort((a, b) => b.size - a.size || times.get(fold(b.name))! - times.get(fold(a.name))!);
  // As many as fit on a card, up to three.
  const unique = [...new Set(ranked.map((f) => f.name))].slice(0, 3);
  while (unique.length > 1 && unique.join(", ").length > 40) unique.pop();
  return unique;
}

export function statCards(gigs: Gig[], today: string, artist: string): StatCard[] {
  if (!gigs.length) return [];
  const year = Number(today.slice(0, 4));
  const short = `’${today.slice(2, 4)}`;
  const { played, announced } = splitByDate(gigs, today);
  const thisYear = played.filter((g) => yearOf(g) === year);
  const stillToCome = announced.filter((g) => yearOf(g) === year).length;
  const festivals = thisYear.filter((g) => g.gig_type === "festival");
  const countries = uniq(thisYear.map((g) => g.venue_country));
  const continents = uniq([...countries].map(continentOf));
  const highlights = festivalHighlights(festivals, played, artist);
  const last = played.reduce<string | null>((max, g) => (!max || g.date > max ? g.date : max), null);

  const cards: StatCard[] = [
    {
      label: `${year} gigs`, value: String(thisYear.length), accent: true,
      sub: stillToCome ? `played, plus ${stillToCome} still to come`
        : thisYear.length ? `across ${plural(countries.size, "country", "countries")}`
        : last ? `last show ${formatMonth(last)}` : "none played yet",
    },
    {
      label: "Career gigs", value: played.length.toLocaleString("en-US"),
      sub: played.length ? `since ${Math.min(...played.map(yearOf))}` : `${announced.length} announced`,
    },
    {
      label: `Festivals ${short}`, value: String(festivals.length),
      sub: highlights.length ? `inc. ${names(highlights)}`
        : `${played.filter((g) => g.gig_type === "festival").length} in career`,
    },
    {
      label: `Countries ${short}`, value: String(countries.size),
      sub: continents.size ? plural(continents.size, "continent")
        : `${uniq(played.map((g) => g.venue_country)).size} in career`,
    },
  ];

  const soldOut = played.filter((g) => g.is_sold_out);
  const byVenue = [...groupBy(played, venueKey).values()].sort((a, b) => b.length - a.length);
  if (soldOut.length) {
    const top = [...groupBy(soldOut, venueKey).values()].sort((a, b) => b.length - a.length)[0];
    cards.push({
      label: "Sold out", value: String(soldOut.length),
      sub: top ? `inc. ${top.length > 1 ? `${top.length}x ` : ""}${top[0].venue_name}` : "career",
    });
  } else {
    const cities = uniq(played.map(cityKey)).size;
    cards.push({ label: "Venues played", value: String(byVenue.length), sub: `in ${plural(cities, "city", "cities")}` });
  }

  const best = residencies(played)[0];
  if (best) {
    const partner = coArtists(best.gigs, artist)[0];
    cards.push({
      label: `${best.city ?? "Venue"} residency ’${String(best.year).slice(2)}`,
      value: `${best.nights} nights`,
      sub: `${best.venue}, ${formatRange(best.from, best.to)}${partner ? ` w/ ${partner.name}` : ""}`,
    });
  } else if (byVenue.length && byVenue[0].length > 1) {
    const [venue] = byVenue;
    const city = venue[0].venue_city && normalizeCity(venue[0].venue_city);
    cards.push({
      label: "Most played venue", value: `${venue.length}x`,
      sub: [venue[0].venue_name, city].filter(Boolean).join(", "),
    });
  }
  return cards;
}

// ── Career trajectory ──

export interface YearPoint {
  year: number;
  gigs: number;
  /** Gigs whose billing is known. */
  known: number;
  headliner: number;
  /** Headline share of known billings, 0-100. Null when no billing is known. */
  billing: number | null;
}

/** Played shows per year, with empty years kept so the time axis stays even. */
export function trajectory(gigs: Gig[], today: string): YearPoint[] {
  const { played } = splitByDate(gigs, today);
  if (!played.length) return [];
  const byYear = groupBy(played, (g) => g.date.slice(0, 4));
  const first = Math.min(...played.map(yearOf));
  const last = Number(today.slice(0, 4));
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const rows = byYear.get(String(first + i)) ?? [];
    const known = rows.filter((g) => g.billing_position).length;
    const headliner = rows.filter((g) => g.billing_position === "headliner").length;
    return {
      year: first + i, gigs: rows.length, known, headliner,
      billing: known ? Math.round((headliner / known) * 100) : null,
    };
  });
}

// ── Compact rows for the browser ──

export interface Place { city: string; country: string | null; lat: number | null; lng: number | null }

/** Sent for every gig, some artists have over 1,000, so empty fields are left out. */
export interface GigRow {
  date: string;
  end?: string;
  /** Festival name for festivals, venue otherwise. */
  title: string;
  /** The other one of the two, when known and different. */
  sub?: string;
  /** Index into places. */
  place?: number;
  type?: GigType;
  billing?: Billing;
  url?: string;
  /** Up to three names from the lineup, and how many more there are. */
  with?: string[];
  more?: number;
  residency?: true;
}

/** Full lineups stay on the server. Newest first. */
export function gigRows(gigs: Gig[], artist: string): { rows: GigRow[]; places: Place[] } {
  const places: Place[] = [];
  const index = new Map<string, number>();
  const resident = new Set(residencies(gigs).flatMap((r) => r.gigs.map((g) => g.id)));
  const self = fold(artist);

  const rows = [...gigs].sort((a, b) => b.date.localeCompare(a.date)).map((g): GigRow => {
    const key = cityKey(g);
    let place: number | undefined;
    if (key) {
      place = index.get(key) ?? places.length;
      if (place === places.length) {
        index.set(key, place);
        places.push({ city: normalizeCity(g.venue_city!), country: g.venue_country, lat: null, lng: null });
      }
      if (places[place].lat === null && g.venue_lat != null && g.venue_lng != null) {
        places[place].lat = Math.round(g.venue_lat * 100) / 100;
        places[place].lng = Math.round(g.venue_lng * 100) / 100;
      }
    }
    const event = g.event_name && (g.gig_type === "festival" ? festivalName(g.event_name, artist) : g.event_name);
    const venue = isTba(g.venue_name) ? "Venue TBA" : g.venue_name;
    const title = g.gig_type === "festival" && event ? event : venue;
    const other = title === event ? (isTba(g.venue_name) ? null : venue) : event;
    const others = g.co_artists.filter((n) => fold(n) !== self);
    return {
      date: g.date, title,
      ...(g.date_end && { end: g.date_end }),
      ...(other && fold(other) !== fold(title) && { sub: other }),
      ...(place !== undefined && { place }),
      ...(g.gig_type && { type: g.gig_type }),
      ...(g.billing_position && { billing: g.billing_position }),
      ...(g.source_url && { url: g.source_url }),
      ...(others.length && { with: others.slice(0, 3) }),
      ...(others.length > 3 && { more: others.length - 3 }),
      ...(resident.has(g.id) && { residency: true as const }),
    };
  });
  return { rows, places };
}

export interface CityVenue { name: string; count: number; from: string; to: string; billing: Billing | null; residency: boolean }
export interface CityStat extends Place {
  id: number; count: number; residency: boolean; major: boolean; venues: CityVenue[];
}

/** Cities by number of shows, each with its venues. Used by the map and the city ranking. */
export function cityStats(rows: GigRow[], places: Place[]): CityStat[] {
  return [...groupBy(rows, (r) => (r.place === undefined ? null : String(r.place))).entries()]
    .map(([place, shows]) => {
      const venues = [...groupBy(shows, (r) => fold(r.title)).values()]
        .map((v): CityVenue => {
          const dates = v.map((r) => r.date).sort();
          const billings = new Set(v.map((r) => r.billing));
          return {
            name: v[0].title, count: v.length, from: dates[0], to: dates[dates.length - 1],
            billing: (billings.size === 1 && v[0].billing) || null,
            residency: v.some((r) => r.residency === true),
          };
        })
        .sort((a, b) => b.count - a.count || b.to.localeCompare(a.to));
      return {
        ...places[Number(place)], id: Number(place), count: shows.length, venues,
        residency: venues.some((v) => v.residency),
        major: shows.some((r) => r.type === "arena" || r.type === "stadium"),
      };
    })
    .sort((a, b) => b.count - a.count || a.city.localeCompare(b.city));
}

// ── Network ──

export interface CoArtist {
  name: string;
  /** Shared bills of up to BIG_LINEUP acts. This is what they're ranked by. */
  shared: number;
  /** Shared bills larger than that. */
  big: number;
  context: string;
  slug: string | null;
}

/** Everyone who shared a bill, closest first. `slugs` maps folded names to profile slugs. */
export function coArtists(gigs: Gig[], artist: string, slugs?: Map<string, string>): CoArtist[] {
  const self = fold(artist);
  const seen = new Map<string, { name: string; small: Gig[]; big: Gig[] }>();
  for (const g of withoutSeasonBills(gigs)) {
    const size = Math.max(g.lineup_size ?? 0, g.co_artists.length + 1);
    const unique = new Map(g.co_artists.map((n) => [fold(n), n.trim()]));
    for (const [key, name] of unique) {
      // Songkick sometimes lists the club itself as a performer.
      if (!key || key === self || key === fold(g.venue_name)) continue;
      const entry = seen.get(key) ?? { name, small: [], big: [] };
      (size > BIG_LINEUP ? entry.big : entry.small).push(g);
      seen.set(key, entry);
    }
  }
  return [...seen.entries()]
    .map(([key, { name, small, big }]) => ({
      name, shared: small.length, big: big.length, slug: slugs?.get(key) ?? null,
      context: sharedContext(small.length ? small : big, artist),
    }))
    .sort((a, b) => b.shared - a.shared || b.big - a.big || a.name.localeCompare(b.name));
}

function sharedContext(gigs: Gig[], artist: string): string {
  const label = (g: Gig) => {
    if (g.gig_type === "festival" && g.event_name) return festivalName(g.event_name, artist);
    return isTba(g.venue_name) ? (g.venue_city ? normalizeCity(g.venue_city) : "Venue TBA") : g.venue_name;
  };
  const top = [...groupBy(gigs, (g) => fold(label(g))).values()].sort((a, b) => b.length - a.length)[0];
  if (top.length > 1) return `${top.length}x at ${label(top[0])}`;
  const last = gigs.reduce((a, b) => (b.date > a.date ? b : a));
  return `${gigs.length > 1 ? "last at " : ""}${label(last)}, ${formatMonth(last.date)}`;
}

export interface Collab { who: string; what: string; when: string; slug: string | null }

/** Release collaborators, then back-to-back sets named in an event title or lineup. */
export function collabs(gigs: Gig[], releases: Release[], artist: string, slugs: Map<string, string>): Collab[] {
  const self = fold(artist);
  const tracks = new Map<string, { who: string; items: Release[] }>();
  for (const r of releases) {
    for (const who of new Set(r.collaborators)) {
      if (fold(who) === self) continue;
      const entry = tracks.get(fold(who)) ?? { who, items: [] };
      entry.items.push(r);
      tracks.set(fold(who), entry);
    }
  }
  const fromReleases = [...tracks.entries()].map(([key, { who, items }]) => {
    const years = [...uniq(items.map(releaseYear))].sort((a, b) => a - b);
    const titles = items.slice(0, 3).map((r) => `“${r.title}”`);
    return {
      who, slug: slugs.get(key) ?? null, latest: years[years.length - 1] ?? 0, n: items.length,
      what: names(titles) + (items.length > 3 ? ` and ${items.length - 3} more` : ""),
      when: years.length > 1 ? `${years[0]}–${years[years.length - 1]}` : String(years[0] ?? ""),
    };
  });

  const sets = gigs.flatMap((g) =>
    [g.event_name ?? "", ...g.co_artists]
      .filter((n) => /\bb2b\b/i.test(n) && fold(n).includes(self))
      .flatMap((n) => festivalName(n).split(/\s+b2b\s+/i).map((p) => p.trim()))
      .filter((who) => who && !fold(who).includes(self))
      .map((who) => ({ who, g })));
  const fromSets = [...groupBy(sets, (s) => fold(s.who)).entries()].map(([key, list]) => {
    const last = list.reduce((a, b) => (b.g.date > a.g.date ? b : a)).g;
    return {
      who: list[0].who, slug: slugs.get(key) ?? null, latest: yearOf(last), n: list.length,
      what: `B2B at ${isTba(last.venue_name) ? last.venue_city ?? "TBA" : last.venue_name}${list.length > 1 ? ` and ${list.length - 1} more` : ""}`,
      when: String(yearOf(last)),
    };
  });

  const order = (a: { n: number; latest: number }, b: { n: number; latest: number }) => b.n - a.n || b.latest - a.latest;
  return [...fromReleases.sort(order), ...fromSets.sort(order)].map(({ who, what, when, slug }) => ({ who, what, when, slug }));
}

export interface ResidencyPartners {
  venue: string; city: string | null; years: string; nights: number; partners: { name: string; shared: number; slug: string | null }[];
}

/** [2010, 2011, 2012, 2016] to "2010–2012, 2016" */
function yearSpans(years: number[]): string {
  const spans: [number, number][] = [];
  for (const y of years) {
    const last = spans[spans.length - 1];
    if (last && y === last[1] + 1) last[1] = y;
    else spans.push([y, y]);
  }
  return spans.map(([from, to]) => (from === to ? from : `${from}–${to}`)).join(", ");
}

/** Who else was on the bill during residencies, one entry per venue. */
export function residencyPartners(gigs: Gig[], artist: string, slugs: Map<string, string>): ResidencyPartners[] {
  return [...groupBy(residencies(gigs), (r) => venueKey(r.gigs[0])).values()]
    .map((runs) => {
      const years = runs.map((r) => r.year).sort((a, b) => a - b);
      return {
        venue: runs[0].venue, city: runs[0].city, years: yearSpans(years),
        nights: runs.reduce((sum, r) => sum + r.nights, 0),
        partners: coArtists(runs.flatMap((r) => r.gigs), artist, slugs).slice(0, 5)
          .map(({ name, shared, big, slug }) => ({ name, shared: shared + big, slug })),
      };
    })
    .filter((r) => r.partners.length)
    .sort((a, b) => b.nights - a.nights);
}

// ── Releases ──

export interface ReleaseRow {
  id: string; year: number | null; title: string; type: string | null; with: string[]; awards: string[]; notes: string[];
}

export const releaseYear = (r: Release): number | null =>
  r.release_year ?? (r.release_date ? Number(r.release_date.slice(0, 4)) : null);

export function releaseRows(releases: Release[], artist: string): ReleaseRow[] {
  return releases
    .map((r) => ({
      id: r.id, year: releaseYear(r), title: r.title, type: r.release_type,
      with: r.collaborators.filter((c) => fold(c) !== fold(artist)),
      awards: r.awards,
      notes: [
        ...Object.entries(r.chart_positions ?? {}).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([chart, n]) => `${chart} #${n}`),
        ...r.certifications,
        ...(r.notable ? [r.notable] : []),
      ],
      date: r.release_date ?? "",
    }))
    .sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || b.date.localeCompare(a.date) || a.title.localeCompare(b.title))
    .map(({ id, year, title, type, with: w, awards, notes }) => ({ id, year, title, type, with: w, awards, notes }));
}

export interface ReleaseSummary { total: number; numberOnes: number; awards: number; labels: string[] }

export function releaseSummary(releases: Release[], artist: Pick<Artist, "label" | "labels">): ReleaseSummary {
  const labels = uniq([...releases.map((r) => r.label), ...(artist.labels.length ? artist.labels : [artist.label])]);
  return {
    total: releases.length,
    numberOnes: releases.reduce((n, r) => n + Object.values(r.chart_positions ?? {}).filter((p) => p === 1).length, 0),
    awards: releases.reduce((n, r) => n + r.awards.length, 0),
    labels: [...labels],
  };
}

// ── Whole profile ──

/** On the road: a show in the last 90 days or one coming up. */
export function isOnTour(gigs: Gig[], today: string): boolean {
  const since = new Date(Date.parse(today) - 90 * 864e5).toISOString().slice(0, 10);
  return gigs.some((g) => g.date >= since);
}

export function buildProfile(
  { artist, gigs, releases, leaderboard }: {
    artist: Artist; gigs: Gig[]; releases: Release[]; leaderboard: Pick<Artist, "name" | "slug">[];
  },
  today: string,
) {
  const slugs = new Map(leaderboard.map((a) => [fold(a.name), a.slug]));
  const { played } = splitByDate(gigs, today);
  const shared = coArtists(played, artist.name, slugs);
  return {
    today,
    cards: statCards(gigs, today, artist.name),
    years: trajectory(gigs, today),
    ...gigRows(gigs, artist.name),
    coArtists: shared.slice(0, 10),
    coArtistTotal: shared.length,
    /** Shows with a published lineup, i.e. what the network is built from. */
    lineups: played.filter((g) => g.co_artists.length).length,
    playedTotal: played.length,
    collabs: collabs(played, releases, artist.name, slugs).slice(0, 12),
    partners: residencyPartners(played, artist.name, slugs).slice(0, 6),
    releases: releaseRows(releases, artist.name),
    releaseSummary: releaseSummary(releases, artist),
  };
}

export type Profile = ReturnType<typeof buildProfile>;
