// Loads the credibility tables and crews from data/seed. The JSON files are the source of
// truth: rows removed there are removed from the tables. "basis" says whether a score comes
// from the spec or is an editorial estimate to review. Safe to re-run.
import crews from "../data/seed/crews.json";
import festivals from "../data/seed/festival-credibility.json";
import venues from "../data/seed/venue-credibility.json";
import { foldName } from "./lib/artist-directory";
import { getSupabase, selectAll, upsertAll } from "./lib/supabase";

interface Entry { name: string; aliases?: string[]; score: number; basis: string; city?: string; country?: string }

async function sync(table: string, key: string, rows: Record<string, unknown>[]) {
  await upsertAll(table, rows, key);
  const names = new Set(rows.map((r) => r[key]));
  const stale = (await selectAll<Record<string, string>>(table, key, {}, key)).map((r) => r[key]).filter((n) => !names.has(n));
  if (stale.length) {
    const { error } = await getSupabase().from(table).delete().in(key, stale);
    if (error) throw new Error(`${table}: ${error.message}`);
  }
  console.log(`${table}: ${rows.length} names`);
}

/** An alias gets its own row, so the tables alone are enough to look a name up. */
const names = (e: Entry) => [e.name, ...(e.aliases ?? [])];

async function main() {
  await sync("venue_credibility", "venue_name", (venues as Entry[]).flatMap((v) =>
    names(v).map((venue_name) => ({ venue_name, score: v.score, city: v.city ?? null, country: v.country ?? null }))));
  await sync("festival_credibility", "festival_name", (festivals as Entry[]).flatMap((f) =>
    names(f).map((festival_name) => ({ festival_name, score: f.score, country: f.country ?? null }))));

  const labels = new Map((await selectAll<{ id: string; slug: string }>("labels", "id,slug")).map((l) => [l.slug, l.id]));
  await upsertAll("crews", crews.map(({ slug, name, label }) => ({ slug, name, label_id: labels.get(label) ?? null })), "slug");
  const crewIds = new Map((await selectAll<{ id: string; slug: string }>("crews", "id,slug")).map((c) => [c.slug, c.id]));
  const artists = new Map((await selectAll<{ id: string; name: string }>("artists", "id,name")).map((a) => [foldName(a.name), a.id]));
  const members = crews.flatMap((c) => c.members.flatMap((m) => {
    const artist_id = artists.get(foldName(m));
    return artist_id ? [{ crew_id: crewIds.get(c.slug)!, artist_id }] : [];
  }));
  await upsertAll("crew_members", members, "crew_id,artist_id");
  console.log(`${crews.length} crews, ${members.length} tracked members`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
