import type { Gig } from "../../src/lib/types";
import { normalizeCity } from "../../src/lib/cities";
import { foldName } from "./artist-directory";

// Songkick is the main gig source. Rows from anywhere else are only added for shows it lacks.

export type GigRow = Pick<Gig, "artist_id" | "date" | "venue_name" | "venue_city" | "venue_region" | "venue_country"
  | "venue_lat" | "venue_lng" | "event_name" | "gig_type" | "billing_position" | "co_artists" | "source" | "source_url">;
type Place = Pick<Gig, "date" | "date_end" | "venue_name" | "venue_city" | "gig_type">;

const GENERIC = new Set(["the", "at", "and", "club", "nightclub", "venue", "park", "center", "centre", "theater",
  "theatre", "hall", "music", "live", "event", "events", "de", "la"]);
const tokens = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** "Shed A At Pier 48" and "Pier 48" are one place. The city's own name proves nothing. */
export function sameVenue(a: string, b: string, city = ""): boolean {
  if (foldName(a) === foldName(b)) return true;
  const skip = new Set([...GENERIC, ...tokens(city), ...tokens(normalizeCity(city))]);
  const inA = new Set(tokens(a).filter((t) => t.length > 1 && !skip.has(t)));
  return tokens(b).some((t) => inA.has(t));
}

/** Whether a show is already on record. Two shows in one city on one day can both be real. */
export function isKnown(show: Place, known: Place[]): boolean {
  const city = normalizeCity(show.venue_city ?? "");
  return known.some((g) => {
    if (show.date < g.date || show.date > (g.date_end ?? g.date)) return false;
    // Cow Palace is in San Francisco on one site and Daly City on another.
    if (foldName(g.venue_name) === foldName(show.venue_name)) return true;
    if (normalizeCity(g.venue_city ?? "") !== city) return false;
    return (show.gig_type === "festival" && g.gig_type === "festival") || sameVenue(g.venue_name, show.venue_name, city);
  });
}

/** Splits one source's shows into rows to save and stored rows to drop. */
export function planSync<T extends Place, S extends Place & { id: string }>(
  shows: T[], others: Place[], stored: S[], mayDrop: (row: S) => boolean,
) {
  const add = shows.filter((s) => !isKnown(s, others));
  const keep = new Set(add.map((s) => `${s.date}|${s.venue_name}`));
  const drop = stored.filter((s) => !keep.has(`${s.date}|${s.venue_name}`) && (isKnown(s, others) || mayDrop(s)));
  return { add, drop };
}
