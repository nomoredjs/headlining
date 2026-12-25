import type { Gig } from "./types";

// Back-to-back sets come from two places: data/seed/b2bs.json, collected from festival lineups and
// press, and the few event names on Songkick that say "b2b".

/** One line of data/seed/b2bs.json. */
export interface B2bRecord { artists: string[]; event: string | null; year: number | null; source_url: string }
export interface B2bSet { event: string | null; year: number | null; url: string | null }
export interface B2bPartner {
  name: string;
  /** Newest first. */
  sets: B2bSet[];
}

export const fold = (s: string): string =>
  s.normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const B2B = /\s+b[23]b\s+/i;
/** "Time Warp 2026 (Friday)" to "Time Warp" */
const plain = (event: string) => event.replace(/\s*\([^)]*\)/g, "").replace(/\s+(19|20)\d\d$/, "").trim() || event;

type SetGig = Pick<Gig, "date" | "venue_name" | "event_name" | "gig_type" | "co_artists"> & Partial<Pick<Gig, "source_url">>;

/** Everyone the artist has played back to back with. `gigs` are past shows. */
export function b2bPartners(artist: string, gigs: SetGig[], records: B2bRecord[]): B2bPartner[] {
  const self = fold(artist);
  const partners = new Map<string, B2bPartner>();
  const add = (name: string, set: B2bSet) => {
    const partner = partners.get(fold(name)) ?? { name, sets: [] };
    const known = partner.sets.some((s) => s.year === set.year && s.event && set.event &&
      (fold(s.event).includes(fold(set.event)) || fold(set.event).includes(fold(s.event))));
    if (!known) partner.sets.push(set);
    partners.set(fold(name), partner);
  };
  for (const r of records) {
    if (!r.artists.some((a) => fold(a) === self)) continue;
    for (const a of r.artists) if (fold(a) !== self) add(a, { event: r.event, year: r.year, url: r.source_url });
  }
  for (const g of gigs) {
    for (const title of [g.event_name ?? "", ...g.co_artists]) {
      const names = plain(title).split(B2B).map((n) => n.trim());
      if (names.length < 2 || !names.some((n) => fold(n) === self)) continue;
      const event = g.gig_type === "festival" && g.event_name && !B2B.test(g.event_name) ? plain(g.event_name) : g.venue_name;
      for (const n of names) if (n && fold(n) !== self) add(n, { event, year: Number(g.date.slice(0, 4)), url: g.source_url ?? null });
    }
  }
  const newest = (p: B2bPartner) => p.sets[0].year ?? 0;
  for (const p of partners.values()) p.sets.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  return [...partners.values()].sort((a, b) => b.sets.length - a.sets.length || newest(b) - newest(a) || a.name.localeCompare(b.name));
}
