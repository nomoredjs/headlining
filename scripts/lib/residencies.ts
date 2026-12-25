import seed from "../../data/seed/residencies.json";
import type { Billing } from "../../src/lib/types";
import type { GigRow } from "./listings";

interface Entry {
  artist: string; venue: string; event: string; billing: Billing | null; source_url: string;
  /** First and last night of a weekly run, or the single nights. */
  weekly?: string[]; dates?: string[];
}
export const venues = seed.venues as Record<string, { name: string; city: string; country: string; lat: number; lng: number }>;
export const entries = seed.nights as Entry[];

const DAY = 86_400_000;

/** Every night of a weekly run. Both ends must fall on the same weekday. */
export function weeklyDates([from, to]: string[]): string[] {
  const [start, end] = [Date.parse(from), Date.parse(to)];
  if (!(end >= start) || (end - start) % (7 * DAY)) throw new Error(`${from} to ${to} is not a whole number of weeks`);
  return Array.from({ length: (end - start) / (7 * DAY) + 1 },
    (_, i) => new Date(start + i * 7 * DAY).toISOString().slice(0, 10));
}

export const residencyNights = (slug: string, artistId: string): GigRow[] =>
  entries.filter((e) => e.artist === slug).flatMap((e) => {
    const v = venues[e.venue];
    return (e.weekly ? weeklyDates(e.weekly) : e.dates ?? []).map((date) => ({
      artist_id: artistId, date, venue_name: v.name, venue_city: v.city, venue_region: null, venue_country: v.country,
      venue_lat: v.lat, venue_lng: v.lng, event_name: e.event, gig_type: "club" as const,
      billing_position: e.billing, co_artists: [], source: "residency", source_url: e.source_url,
    }));
  });
