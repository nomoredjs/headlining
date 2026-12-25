import {
  billmates, calibrate, closeness, fade, fadeYear, fold, HALF_LIFE, mixSignals, toScale,
  type ScoreArtist, type ScoreGig, type ScoreRelease, type ScoringContext, type Signals,
} from "./axis-scores";
import type { Artist } from "./types";

// Scene Authority: does the underground respect you? The spec computes it from a graph.
//
//   company   who you share bills with more than chance would predict, and their authority
//   b2bs      the authority of the artists you play back to back with
//   labels    who else is on the labels you release on, and whether you run one
//   years     how long you've been playing, up to 15
//   rooms     the credibility of the clubs you play
//
// The spec also asks for editorial picks, which nothing collected covers. A hand score fills that
// gap, worth half for the artists who have one. It is also what the graph starts from.

const WEIGHTS = { company: 0.35, b2bs: 0.2, labels: 0.1, years: 0.25, rooms: 0.1 };
const HAND_SHARE = 0.5;
/**
 * How well the formula predicts a hand score (their correlation, about 0.7). Without a hand score
 * the best guess at it is the formula's, pulled this far toward the average.
 */
const AGREEMENT = 0.7;
const FULL_CAREER = 15;
const ROUNDS = 5;
const CEILING = 98;

export interface AuthorityArtist {
  slug: string;
  artist: Pick<ScoreArtist, "name" | "b2bs"> & Pick<Artist, "label" | "labels">;
  gigs: ScoreGig[];
  releases: Pick<ScoreRelease, "label">[];
  ownsLabel: boolean;
  /** Hand score, if any. */
  hand?: number;
  /** Whether the hand score is one of the spec's, which set the scale. */
  reference: boolean;
}

/** Weighted average that starts from a typical value counting as much as `start` entries. */
const weigh = (xs: { score: number; weight: number }[], typical: number, start: number) =>
  (xs.reduce((s, x) => s + x.score * x.weight, 0) + typical * start) / (xs.reduce((s, x) => s + x.weight, 0) + start);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** "Drumcode Records" and "Drumcode" are one label. */
export const labelKey = (name: string): string =>
  fold(name).replace(/\b(records?|recordings?|music|label|ltd|limited|digital)\b/g, "").replace(/\s+/g, " ").trim() || fold(name);

type Ties = Map<string, Map<string, number>>;

/** How closely each pair of tracked artists shares bills. The better documented side counts. */
export function findTies(artists: Pick<AuthorityArtist, "slug" | "artist" | "gigs">[], today: string): Ties {
  const slugs = new Map(artists.map((a) => [fold(a.artist.name), a.slug]));
  const ties: Ties = new Map(artists.map((a) => [a.slug, new Map()]));
  for (const { slug, artist, gigs } of artists) {
    const mine = new Map<string, number>();
    for (const g of gigs) {
      if (g.date > today) continue;
      const others = billmates(g, fold(artist.name));
      const weight = fade(g.date, today, HALF_LIFE.connectivity) * closeness(others.length);
      for (const n of others) {
        const other = slugs.get(n);
        if (other) mine.set(other, (mine.get(other) ?? 0) + weight);
      }
    }
    for (const [other, w] of mine) {
      const best = Math.max(w, ties.get(slug)!.get(other) ?? 0);
      ties.get(slug)!.set(other, best);
      ties.get(other)!.set(slug, best);
    }
  }
  return ties;
}

/**
 * Average authority of an artist's company. Everyone plays the giant festivals with everyone, so
 * a tie counts by how far it exceeds what two artists that busy would share by chance.
 */
export function companyOf(slug: string, ties: Ties, authority: Map<string, number>, typical: number): number {
  const total = (s: string) => [...ties.get(s)!.values()].reduce((a, b) => a + b, 0);
  const all = [...ties.keys()].reduce((sum, s) => sum + total(s), 0);
  let [weight, value] = [1, typical];
  for (const [other, shared] of ties.get(slug)!) {
    const known = authority.get(other);
    if (known === undefined) continue;
    const chance = (total(slug) * total(other)) / all;
    const w = ((shared + 0.5) / (chance + 0.5)) ** 2 * Math.sqrt(shared);
    weight += w;
    value += w * known;
  }
  return value / weight;
}

export function sceneAuthority(
  artists: AuthorityArtist[], institutions: Set<string>, ctx: Pick<ScoringContext, "today" | "venueScore">,
): Map<string, number> {
  const { today } = ctx;
  const typical = mean(artists.flatMap((a) => (a.reference ? a.hand! : [])));
  const ties = findTies(artists, today);

  const slugs = new Map(artists.map((a) => [fold(a.artist.name), a.slug]));
  const sets = new Map(artists.map((a) => [a.slug, a.artist.b2bs.flatMap((p) => {
    const slug = slugs.get(fold(p.name));
    return slug ? [[slug, fadeYear(p.sets[0].year, today, HALF_LIFE.connectivity)] as const] : [];
  })]));

  const labelsOf = new Map(artists.map((a) => [a.slug, new Set(
    [a.artist.label, ...(a.artist.labels ?? []), ...a.releases.map((r) => r.label)].flatMap((l) => (l ? [labelKey(l)] : [])))]));
  const roster = new Map<string, string[]>();
  for (const [slug, labels] of labelsOf) for (const l of labels) roster.set(l, [...(roster.get(l) ?? []), slug]);

  const fixed = new Map(artists.map((a) => {
    const played = a.gigs.filter((g) => g.date <= today);
    if (played.length < 20) return [a.slug, null];
    // The first 2% is skipped: one early show filed under the wrong artist shouldn't add a decade.
    const dates = played.map((g) => g.date).sort();
    const start = Number(dates[Math.floor(dates.length * 0.02)].slice(0, 4));
    const span = Number(today.slice(0, 4)) + 1 - start;
    const busy = new Set(dates.map((d) => Number(d.slice(0, 4))).filter((y) => y >= start)).size;
    const rooms = played.flatMap((g) => {
      const score = g.gig_type === "club" ? ctx.venueScore(g.venue_name, g.venue_city) : null;
      return score === null ? [] : [{ score, weight: fade(g.date, today, HALF_LIFE.club) }];
    });
    return [a.slug, {
      years: (Math.min(1, span / FULL_CAREER) * busy) / span,
      rooms: weigh(rooms, 60, 3),
    }];
  }));

  const signalsOf = (a: AuthorityArtist, authority: Map<string, number>): Signals | null => {
    const own = fixed.get(a.slug);
    if (!own) return null;
    const shared = [...labelsOf.get(a.slug)!].flatMap((l) => {
      const others = roster.get(l)!.flatMap((s) => (s !== a.slug && authority.has(s) ? [authority.get(s)!] : []));
      const known = institutions.has(l) ? [...others, typical + 10] : others;
      return known.length ? [mean(known)] : [];
    });
    return {
      ...own,
      company: companyOf(a.slug, ties, authority, typical),
      // Starts from a typical partner, so one famous friend doesn't decide it.
      b2bs: weigh([...(sets.get(a.slug) ?? [])].flatMap(([s, w]) => (authority.has(s) ? [{ score: authority.get(s)!, weight: w }] : [])), typical, 1),
      labels: (shared.reduce((x, y) => x + y, 0) + 2 * typical) / (shared.length + 2) + (a.ownsLabel ? 2 : 0),
    };
  };

  // Hand scores start the graph. Each round then scores everyone from their neighbours' last score.
  let authority = new Map(artists.flatMap((a) => (a.hand === undefined ? [] : [[a.slug, a.hand] as const])));
  for (let round = 0; round < ROUNDS; round++) {
    const signals = new Map(artists.map((a) => [a.slug, signalsOf(a, authority)]));
    const scale = calibrate(artists.flatMap((a) => {
      const own = signals.get(a.slug);
      return a.reference && own ? [{ signals: own, score: a.hand! }] : [];
    }), WEIGHTS);
    authority = new Map(artists.flatMap((a) => {
      const own = signals.get(a.slug);
      const computed = own ? Math.min(CEILING, toScale(mixSignals(own, WEIGHTS, scale.signals), scale)) : undefined;
      const judged = a.hand ?? (computed === undefined ? undefined : typical + AGREEMENT * (computed - typical));
      const score = computed === undefined || judged === undefined ? judged
        : HAND_SHARE * judged + (1 - HAND_SHARE) * computed;
      return score === undefined ? [] : [[a.slug, score] as const];
    }));
  }
  return new Map([...authority].map(([slug, score]) => [slug, Math.round(score)]));
}
