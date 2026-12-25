// Loads data/snapshot into the configured database. Adds and updates by default.
// --replace first deletes gigs and releases of the snapshot's artists, which clears
// out rows left behind by earlier versions of the scrapers.
import { promises as fs } from "node:fs";
import path from "node:path";
import { getSupabase, selectAll, upsertAll } from "./lib/supabase";

const DIR = path.join("data", "snapshot");
type Row = Record<string, unknown> & { id?: string; artist_id?: string };

const read = async (file: string) => JSON.parse(await fs.readFile(path.join(DIR, file), "utf8")) as Row[];

async function main() {
  const artists = await read("artists.json");
  const strip = (row: Row) => {
    const copy = { ...row };
    delete copy.id;
    return copy;
  };
  await upsertAll("artists", artists.map(strip), "slug");

  // The target database has its own artist ids, so everything is matched by slug.
  const idBySlug = new Map((await selectAll<{ id: string; slug: string }>("artists", "id,slug")).map((a) => [a.slug, a.id]));
  const localId = new Map(artists.map((a) => [a.id, idBySlug.get(a.slug as string)]));
  const relink = (rows: Row[]) => rows.map((r) => ({ ...strip(r), artist_id: localId.get(r.artist_id) }));

  await upsertAll("artist_scores", relink(await read("scores.json")), "artist_id,scored_at");
  await upsertAll("audience_stats", relink(await read("audience.json")), "artist_id,date");
  await upsertAll("top_tracks", relink(await read("tracks.json")), "artist_id,position");

  let gigCount = 0;
  let releaseCount = 0;
  for (const { slug } of artists) {
    const gigs = relink(await read(`gigs/${slug}.json`));
    const releases = relink(await read(`releases/${slug}.json`));
    if (process.argv.includes("--replace")) {
      for (const table of ["gigs", "releases"]) {
        const { error } = await getSupabase().from(table).delete().eq("artist_id", idBySlug.get(slug as string)!);
        if (error) throw new Error(`${table}: ${error.message}`);
      }
    }
    await upsertAll("gigs", gigs, "artist_id,date,venue_name");
    await upsertAll("releases", releases, "artist_id,title");
    gigCount += gigs.length;
    releaseCount += releases.length;
  }
  console.log(`Loaded ${artists.length} artists, ${gigCount} gigs, ${releaseCount} releases`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
