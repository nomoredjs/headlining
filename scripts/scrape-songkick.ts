// Full gig history and upcoming dates from Songkick.
//   npx tsx --env-file=.env.local scripts/scrape-songkick.ts dom-dolla | --all  [--dry-run]
import { foldName, recordPerformers, resolveSongkickId, saveDirectory } from "./lib/artist-directory";
import { inferBilling, inferGigType } from "./lib/gig-utils";
import { fetchText } from "./lib/http";
import { currentName, hasNextPage, pageArtist, parseEvents, type SongkickEvent } from "./lib/songkick";
import { getSupabase, getTargets, selectAll, upsertAll, type ScriptArtist } from "./lib/supabase";
import type { Gig } from "../src/lib/types";
import closures from "../data/seed/closures.json";
import namesakes from "../data/seed/songkick-namesakes.json";

const dryRun = process.argv.includes("--dry-run");
const MAX_PAGES = 100;

async function fetchAll(id: string, name: string): Promise<SongkickEvent[]> {
  const base = `https://www.songkick.com/artists/${id}`;
  const events = new Map<string, SongkickEvent>();
  for (const section of ["gigography", "calendar"]) {
    for (let page = 1; page <= MAX_PAGES; page++) {
      const html = await fetchText(`${base}/${section}?page=${page}`);
      const owner = section === "gigography" && page === 1 ? pageArtist(html) : null;
      if (owner && foldName(currentName(id, owner)) !== foldName(name)) throw new Error(`Songkick ${id} is ${owner}, not ${name}`);
      const found = parseEvents(html);
      for (const e of found) events.set(e.id, e);
      console.log(`  ${section} page ${page}: ${found.length} events`);
      if (!found.length || !hasNextPage(html)) break;
    }
  }
  return [...events.values()];
}

interface Namesake { before?: string; venues?: string[]; cities?: string[]; with?: string[] }

/** Songkick files some namesakes' shows under the DJ. The known ones are listed in the seed data. */
function isNamesake(e: SongkickEvent, slug: string): boolean {
  const rule = (namesakes as Record<string, Namesake>)[slug];
  return !!rule && (
    e.date < (rule.before ?? "") ||
    !!rule.venues?.includes(e.venue) ||
    !!rule.cities?.includes(e.city ?? "") ||
    e.performers.some((p) => rule.with?.includes(p.name)));
}

/** Shows listed at a venue while it was shut never happened. */
export const wasShut = (e: Pick<SongkickEvent, "venue" | "date">): boolean =>
  closures.some((c) => c.venues.includes(e.venue) && e.date >= c.from && e.date <= c.to);

export function toGig(e: SongkickEvent, artist: Pick<ScriptArtist, "id" | "name">, songkickId: string) {
  const index = e.performers.findIndex((p) => p.id === songkickId || foldName(p.name) === foldName(artist.name));
  const alone = e.performers.length < 2;
  // A lone name on a festival row is a placeholder, not a lineup.
  const position = index < 0 || (e.kind === "festival" && alone) ? null : index + 1;
  return {
    artist_id: artist.id,
    date: e.date,
    date_end: e.dateEnd,
    venue_name: e.venue,
    venue_city: e.city,
    venue_region: e.region,
    venue_country: e.country,
    venue_lat: e.lat,
    venue_lng: e.lng,
    event_name: e.title,
    gig_type: e.kind === "festival" ? "festival" : inferGigType(e.title ?? "", e.venue, e.performers.length),
    billing_position: inferBilling(e.kind, e.performers.map((p) => p.name), position, e.billedWith),
    lineup_position: position,
    lineup_size: position ? e.performers.length : null,
    co_artists: e.performers.filter((_, i) => i !== index).map((p) => p.name),
    source: "songkick",
    source_id: e.id,
    source_url: e.url,
  };
}

type Row = ReturnType<typeof toGig>;
type Stored = Pick<Gig, "id" | "date" | "venue_name" | "venue_lat" | "venue_lng" | "co_artists"
  | "lineup_position" | "lineup_size"> & { source_id: string | null };

/** Artist pages lack festival lineups and some coordinates, so keep what later scripts filled in. */
export function keepEnriched(row: Row, stored?: Stored): Row {
  if (!stored) return row;
  const located = row.venue_lat == null ? { venue_lat: stored.venue_lat, venue_lng: stored.venue_lng } : {};
  const lineup = row.lineup_size == null && stored.lineup_size != null && stored.source_id === row.source_id
    ? { co_artists: stored.co_artists, lineup_position: stored.lineup_position, lineup_size: stored.lineup_size }
    : {};
  return { ...row, ...located, ...lineup };
}

/** Drops rows the source no longer has: cancelled shows, moved dates, venues that were TBA. */
async function deleteStale(stored: Stored[], rows: Row[]): Promise<number> {
  const current = new Set(rows.map((r) => `${r.date}|${r.venue_name}`));
  const stale = stored.filter((g) => !current.has(`${g.date}|${g.venue_name}`));
  if (stale.length > stored.length / 4) {
    console.warn(`  Kept ${stale.length} rows missing from the source: too many to be cancellations`);
    return 0;
  }
  for (let i = 0; i < stale.length; i += 100) {
    const { error } = await getSupabase().from("gigs").delete().in("id", stale.slice(i, i + 100).map((g) => g.id));
    if (error) throw new Error(error.message);
  }
  return stale.length;
}

async function scrape(artist: ScriptArtist): Promise<boolean> {
  const id = artist.songkick_id ?? (await resolveSongkickId(artist.name));
  console.log(`\n${artist.name} (Songkick ${id ?? "not found"})`);
  if (!id) return false;

  const events = (await fetchAll(id, artist.name)).filter((e) => !isNamesake(e, artist.slug) && !wasShut(e));
  await recordPerformers(events.flatMap((e) => e.performers));

  // One row per venue per night. Day and night parties at the same venue merge lineups.
  const gigs = new Map<string, Row>();
  for (const e of events) {
    const gig = toGig(e, artist, id);
    const key = `${gig.date}|${gig.venue_name}`;
    const seen = gigs.get(key);
    gigs.set(key, seen
      ? { ...(seen.co_artists.length >= gig.co_artists.length ? seen : gig),
          co_artists: [...new Set([...seen.co_artists, ...gig.co_artists])] }
      : gig);
  }
  const stored = await selectAll<Stored>("gigs",
    "id,date,venue_name,venue_lat,venue_lng,co_artists,lineup_position,lineup_size,source_id",
    { artist_id: artist.id, source: "songkick" });
  const storedByKey = new Map(stored.map((g) => [`${g.date}|${g.venue_name}`, g]));
  const rows = [...gigs].map(([key, gig]) => keepEnriched(gig, storedByKey.get(key)));
  console.log(`  ${rows.length} gigs, ${rows.filter((g) => g.venue_lat == null).length} without coordinates`);
  if (dryRun) return true;

  const { error } = await getSupabase().from("artists").update({ songkick_id: id }).eq("id", artist.id);
  if (error) throw new Error(error.message);
  await upsertAll("gigs", rows, "artist_id,date,venue_name");
  const dropped = await deleteStale(stored, rows);
  if (dropped) console.log(`  ${dropped} stale gigs removed`);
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

if (process.argv[1]?.endsWith("scrape-songkick.ts")) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
