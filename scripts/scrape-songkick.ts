// Full gig history and upcoming dates from Songkick.
//   npx tsx --env-file=.env.local scripts/scrape-songkick.ts dom-dolla | --all  [--dry-run]
import { foldName, recordPerformers, resolveSongkickId, saveDirectory } from "./lib/artist-directory";
import { inferBilling, inferGigType } from "./lib/gig-utils";
import { fetchText } from "./lib/http";
import { hasNextPage, parseEvents, type SongkickEvent } from "./lib/songkick";
import { getSupabase, getTargets, upsertAll, type ScriptArtist } from "./lib/supabase";

const dryRun = process.argv.includes("--dry-run");
const MAX_PAGES = 100;

async function fetchAll(id: string): Promise<SongkickEvent[]> {
  const base = `https://www.songkick.com/artists/${id}`;
  const events = new Map<string, SongkickEvent>();
  for (const section of ["gigography", "calendar"]) {
    for (let page = 1; page <= MAX_PAGES; page++) {
      const html = await fetchText(`${base}/${section}?page=${page}`);
      const found = parseEvents(html);
      for (const e of found) events.set(e.id, e);
      console.log(`  ${section} page ${page}: ${found.length} events`);
      if (!found.length || !hasNextPage(html)) break;
    }
  }
  return [...events.values()];
}

export function toGig(e: SongkickEvent, artist: Pick<ScriptArtist, "id" | "name">, songkickId: string) {
  const index = e.performers.findIndex((p) => p.id === songkickId || foldName(p.name) === foldName(artist.name));
  const alone = e.performers.length < 2;
  // A lone name on a festival row is a placeholder, not a lineup.
  const position = index < 0 || (e.kind === "festival" && alone) ? null : index + 1;
  const size = position ? e.performers.length : null;
  return {
    artist_id: artist.id,
    date: e.date,
    date_end: e.dateEnd,
    venue_name: e.venue,
    venue_city: e.city,
    venue_country: e.country,
    venue_lat: e.lat,
    venue_lng: e.lng,
    event_name: e.title,
    gig_type: e.kind === "festival" ? "festival" : inferGigType(e.title ?? "", e.venue),
    billing_position: inferBilling(e.kind, position, size),
    lineup_position: position,
    lineup_size: size,
    co_artists: e.performers.filter((_, i) => i !== index).map((p) => p.name),
    source: "songkick",
    source_id: e.id,
    source_url: e.url,
  };
}

async function scrape(artist: ScriptArtist): Promise<boolean> {
  const id = artist.songkick_id ?? (await resolveSongkickId(artist.name));
  console.log(`\n${artist.name} (Songkick ${id ?? "not found"})`);
  if (!id) return false;

  const events = await fetchAll(id);
  await recordPerformers(events.flatMap((e) => e.performers));

  // One row per venue per night. Day and night parties at the same venue merge lineups.
  const gigs = new Map<string, ReturnType<typeof toGig>>();
  for (const e of events) {
    const gig = toGig(e, artist, id);
    const key = `${gig.date}|${gig.venue_name}`;
    const seen = gigs.get(key);
    gigs.set(key, seen
      ? { ...(seen.co_artists.length >= gig.co_artists.length ? seen : gig),
          co_artists: [...new Set([...seen.co_artists, ...gig.co_artists])] }
      : gig);
  }
  const rows = [...gigs.values()];
  console.log(`  ${rows.length} gigs, ${rows.filter((g) => g.venue_lat == null).length} without coordinates`);
  if (dryRun) return true;

  const { error } = await getSupabase().from("artists").update({ songkick_id: id }).eq("id", artist.id);
  if (error) throw new Error(error.message);
  await upsertAll("gigs", rows, "artist_id,date,venue_name");
  return rows.length > 0;
}

async function main() {
  // Lineups scraped for one artist can reveal another's ID, so unresolved artists get
  // further passes for as long as each pass makes progress.
  let queue = await getTargets();
  const failed: string[] = [];
  while (queue.length) {
    const unresolved: ScriptArtist[] = [];
    for (const artist of queue) {
      try {
        if (!(await scrape(artist))) unresolved.push(artist);
      } catch (err) {
        console.error(`  Failed: ${(err as Error).message}`);
        failed.push(artist.slug);
      }
      await saveDirectory();
    }
    if (unresolved.length === queue.length) {
      failed.push(...unresolved.map((a) => a.slug));
      break;
    }
    queue = unresolved;
  }
  if (failed.length) {
    console.error(`\nNo gigs for: ${failed.join(", ")}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
