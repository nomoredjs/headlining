// Inserts the starting roster and its hand-scored ratings. Safe to re-run: artists are
// updated in place, and a score is only added to artists that have none.
import artists from "../data/seed/artists.json";
import instagram from "../data/seed/instagram.json";
import { getSupabase, selectAll, upsertAll } from "./lib/supabase";

async function main() {
  // Origin and genres are starting values: once an artist exists, scraped details win.
  const known = new Set((await selectAll<{ slug: string }>("artists", "slug", {}, "slug")).map((a) => a.slug));
  const added = artists.filter((a) => !known.has(a.slug));
  await upsertAll("artists", added.map(({ slug, name, origin, genres }) => ({ slug, name, origin, genres })), "slug");
  await upsertAll("artists", artists.map(({ slug, name, djmag_2025_position }) => ({ slug, name, djmag_2025_position })), "slug");
  // Upserted apart from the rest so an artist without a verified ID keeps whatever is stored.
  await upsertAll("artists",
    artists.flatMap(({ slug, name, songkick_id }) => (songkick_id ? [{ slug, name, songkick_id }] : [])), "slug");

  const names = new Map(artists.map((a) => [a.slug, a.name]));
  await upsertAll("artists", instagram.accounts.flatMap((a) => {
    const name = names.get(a.artist);
    return name ? [{ slug: a.artist, name, instagram: a.handle, instagram_followers: a.followers }] : [];
  }), "slug");

  const ids = new Map((await selectAll<{ id: string; slug: string }>("artists", "id,slug")).map((a) => [a.slug, a.id]));
  const scored = new Set((await selectAll<{ artist_id: string }>("artist_scores", "artist_id")).map((s) => s.artist_id));
  // Artists without a full set of hand scores get theirs from compute-scores.
  const rows = artists.flatMap((a) => {
    const artist_id = ids.get(a.slug)!;
    return scored.has(artist_id) || !a.scores || !("festival" in a.scores) ? [] : [{
      artist_id, ...a.scores, trajectory: a.trajectory, note: a.note, source: "seed",
      axis_sources: Object.fromEntries(Object.keys(a.scores).map((k) => [k, "seed"])),
    }];
  });
  if (rows.length) {
    const { error } = await getSupabase().from("artist_scores").insert(rows);
    if (error) throw new Error(error.message);
  }
  console.log(`${artists.length} artists, ${rows.length} new scores`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
