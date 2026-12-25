// Writes the database to data/snapshot, which the site uses when Supabase isn't
// configured and snapshot-load.ts uses to fill a new database without scraping.
import { promises as fs } from "node:fs";
import path from "node:path";
import { selectAll } from "./lib/supabase";

const OUT = path.join("data", "snapshot");
type Row = Record<string, unknown>;

// One row per line keeps git diffs readable.
async function write(file: string, rows: Row[]) {
  const target = path.join(OUT, file);
  await fs.mkdir(path.dirname(target), { recursive: true });
  const skip = new Set(["created_at", "updated_at"]);
  const body = rows
    .map((row) => JSON.stringify(Object.fromEntries(Object.entries(row).filter(([k]) => !skip.has(k)))))
    .join(",\n");
  await fs.writeFile(target, `[\n${body}\n]\n`);
}

const byArtist = (rows: Row[], artistId: unknown) => rows.filter((r) => r.artist_id === artistId);

async function main() {
  const [artists, scores, gigs, releases, audience, tracks] = await Promise.all([
    selectAll<Row>("artists", "*", {}, "slug"),
    selectAll<Row>("artist_scores"),
    selectAll<Row>("gigs"),
    selectAll<Row>("releases"),
    selectAll<Row>("audience_stats"),
    selectAll<Row>("top_tracks"),
  ]);
  const text = (row: Row, key: string) => String(row[key] ?? "");
  gigs.sort((a, b) => text(a, "date").localeCompare(text(b, "date")) || text(a, "venue_name").localeCompare(text(b, "venue_name")));
  releases.sort((a, b) => text(a, "release_year").localeCompare(text(b, "release_year")) || text(a, "title").localeCompare(text(b, "title")));
  const order = new Map(artists.map((a, i) => [a.id, i]));
  scores.sort((a, b) => order.get(a.artist_id)! - order.get(b.artist_id)! || text(a, "scored_at").localeCompare(text(b, "scored_at")));

  const bySlug = (key: string) => (a: Row, b: Row) =>
    order.get(a.artist_id)! - order.get(b.artist_id)! || text(a, key).localeCompare(text(b, key), "en", { numeric: true });
  audience.sort(bySlug("date"));
  tracks.sort(bySlug("position"));

  await write("artists.json", artists);
  await write("audience.json", audience);
  await write("tracks.json", tracks);
  await write("scores.json", scores);
  for (const artist of artists) {
    await write(`gigs/${artist.slug}.json`, byArtist(gigs, artist.id));
    await write(`releases/${artist.slug}.json`, byArtist(releases, artist.id));
  }
  console.log(`${artists.length} artists, ${scores.length} scores, ${gigs.length} gigs, ${releases.length} releases`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
