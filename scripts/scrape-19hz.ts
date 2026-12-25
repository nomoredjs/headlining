// Upcoming US and Canadian shows from 19hz.info that Songkick lacks.
//   npx tsx --env-file=.env.local scripts/scrape-19hz.ts mau-p | --all  [--dry-run]
import type { Gig } from "../src/lib/types";
import { foldName } from "./lib/artist-directory";
import { inferGigType } from "./lib/gig-utils";
import { fetchText } from "./lib/http";
import type { GigRow } from "./lib/listings";
import { parseListings, plays, REGIONS, regionUrl, type Listing, type Region } from "./lib/nineteen-hz";
import { getTargets, selectAll } from "./lib/supabase";
import { syncGigs } from "./lib/sync-gigs";

const dryRun = process.argv.includes("--dry-run");

async function main() {
  const targets = await getTargets();
  const found: { region: Region; listing: Listing }[] = [];
  const read = new Set<string>();
  for (const region of REGIONS) {
    try {
      const listings = parseListings(await fetchText(regionUrl(region)));
      if (!listings.length) throw new Error("no events on the page");
      read.add(regionUrl(region));
      found.push(...listings.map((listing) => ({ region, listing })));
    } catch (err) {
      console.error(`  ${region.page} failed: ${(err as Error).message}`);
    }
  }
  if (!read.size) throw new Error("19hz: no region could be read");
  console.log(`${found.length} events in ${read.size} of ${REGIONS.length} regions`);

  // Spell places the way Songkick does, so one city isn't counted twice.
  const states = new Map<string, string>();
  for (const g of await selectAll<Gig>("gigs", "id,venue_city,venue_region,venue_country,source")) {
    if (g.source === "songkick" && g.venue_city && g.venue_region) states.set(`${g.venue_city}|${g.venue_country}`, g.venue_region);
  }
  const roster = new Map((await selectAll<{ id: string; name: string }>("artists", "id,name")).map((a) => [foldName(a.name), a.name]));
  const today = new Date().toISOString().slice(0, 10);

  let total = 0;
  for (const artist of targets) {
    const rows = new Map<string, GigRow>();
    for (const { region, listing: l } of found.filter((f) => plays(f.listing, artist.name))) {
      const solo = l.acts.length === 1;
      rows.set(`${l.date}|${l.venue}`, {
        artist_id: artist.id, date: l.date, venue_name: l.venue, venue_city: l.city,
        venue_region: l.state ?? states.get(`${l.city}|${region.country}`) ?? region.state, venue_country: region.country,
        venue_lat: null, venue_lng: null, event_name: solo ? null : l.title,
        gig_type: inferGigType(l.title, l.venue, l.acts.length), billing_position: solo ? "headliner" : null,
        // Titles mix event names with acts, so only names we know for certain are kept.
        co_artists: [...new Set(l.acts.map((a) => roster.get(foldName(a))).filter((n): n is string => !!n && n !== artist.name))],
        source: "19hz", source_url: regionUrl(region),
      });
    }
    // Past shows drop off the calendar and stay ours. A future one that vanished was cancelled.
    const { rows: saved, fresh, dropped, known } = await syncGigs(artist.id, "19hz", [...rows.values()], {
      dryRun, mayDrop: (g) => g.date >= today && read.has(g.source_url ?? ""),
    });
    if (rows.size || dropped) {
      console.log(`${artist.name}: ${fresh} new, ${known} already on record, ${dropped} removed`);
      for (const g of saved) console.log(`  ${g.date} ${g.venue_name}, ${g.venue_city} ${g.venue_region}`);
    }
    total += fresh;
  }
  console.log(`${total} new shows${dryRun ? " (dry run, nothing saved)" : ""}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
