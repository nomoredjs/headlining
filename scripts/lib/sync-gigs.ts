import type { Gig } from "../../src/lib/types";
import { planSync, type GigRow } from "./listings";
import { getSupabase, selectAll, upsertAll } from "./supabase";

/** Saves one source's shows for an artist, leaving out any another source already has. */
export async function syncGigs(
  artistId: string, source: string, shows: GigRow[], opts: { dryRun: boolean; mayDrop: (row: Gig) => boolean },
) {
  const all = await selectAll<Gig>("gigs", "*", { artist_id: artistId });
  const stored = all.filter((g) => g.source === source);
  const { add, drop } = planSync(shows.map((s) => ({ ...s, date_end: null })),
    all.filter((g) => g.source !== source), stored, opts.mayDrop);
  const place = new Map(stored.map((g) => [`${g.date}|${g.venue_name}`, g]));
  const rows = add.map((s) => {
    const old = place.get(`${s.date}|${s.venue_name}`);
    return { ...s, venue_lat: s.venue_lat ?? old?.venue_lat ?? null, venue_lng: s.venue_lng ?? old?.venue_lng ?? null };
  });
  const fresh = rows.filter((s) => !place.has(`${s.date}|${s.venue_name}`)).length;
  if (!opts.dryRun) {
    if (drop.length) {
      const { error } = await getSupabase().from("gigs").delete().in("id", drop.map((g) => g.id));
      if (error) throw new Error(error.message);
    }
    await upsertAll("gigs", rows, "artist_id,date,venue_name");
  }
  return { rows, fresh, dropped: drop.length, known: shows.length - add.length };
}
