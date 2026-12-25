// Gives gigs without coordinates a position: the same venue's from another gig if we have
// it, otherwise the city's from OpenStreetMap. Safe to re-run.
//   npx tsx --env-file=.env.local scripts/backfill-geocode.ts [slug | --all]
import { geocodeCity, type Coordinates } from "./lib/geocode";
import { getSupabase, getTargets, selectAll } from "./lib/supabase";

interface Place {
  id: string;
  artist_id: string;
  venue_name: string;
  venue_city: string | null;
  venue_region: string | null;
  venue_country: string | null;
  venue_lat: number | null;
  venue_lng: number | null;
}

const venueKey = (g: Place) => `${g.venue_name}|${g.venue_city}|${g.venue_region}|${g.venue_country}`.toLowerCase();

async function main() {
  const argv = process.argv.slice(2);
  const targets = new Set((await getTargets(argv.length ? argv : ["--all"])).map((a) => a.id));
  const gigs = await selectAll<Place>("gigs",
    "id,artist_id,venue_name,venue_city,venue_region,venue_country,venue_lat,venue_lng");

  const venues = new Map<string, Coordinates>();
  for (const g of gigs) {
    if (g.venue_lat != null && g.venue_lng != null) venues.set(venueKey(g), { lat: g.venue_lat, lng: g.venue_lng });
  }

  const groups = new Map<string, Place[]>();
  for (const g of gigs) {
    if (g.venue_lat == null && g.venue_city && targets.has(g.artist_id)) {
      groups.set(venueKey(g), [...(groups.get(venueKey(g)) ?? []), g]);
    }
  }
  console.log(`${groups.size} venues without coordinates`);

  let updated = 0;
  const missing = new Set<string>();
  for (const [key, rows] of groups) {
    const { venue_city, venue_region, venue_country } = rows[0];
    const at = venues.get(key) ?? (await geocodeCity(venue_city!, venue_country ?? "", venue_region ?? ""));
    if (!at) {
      missing.add(`${venue_city}, ${venue_country}`);
      continue;
    }
    for (let i = 0; i < rows.length; i += 100) {
      const { error } = await getSupabase().from("gigs").update({ venue_lat: at.lat, venue_lng: at.lng })
        .in("id", rows.slice(i, i + 100).map((g) => g.id));
      if (error) throw new Error(error.message);
    }
    updated += rows.length;
  }
  console.log(`${updated} gigs located`);
  if (missing.size) console.warn(`Not found: ${[...missing].join("; ")}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
