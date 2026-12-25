// Loads seed-labels.csv into labels, and links the labels our artists own. Safe to re-run.
import { promises as fs } from "node:fs";
import crews from "../data/seed/crews.json";
import { matchOwners, parseLabels } from "./lib/labels";
import { selectAll, upsertAll } from "./lib/supabase";

// CLAUDE.md step 1.5. Kompakt is on that list but not in the CSV.
const INSTITUTIONS = new Set(["drumcode", "afterlife", "defected", "innervisions", "kompakt", "tresor-records"]);

async function main() {
  const labels = parseLabels(await fs.readFile("seed-labels.csv", "utf8"));
  const artists = await selectAll<{ id: string; name: string }>("artists", "id,name");
  const owned = labels.map((l) => ({ ...l, tracked: matchOwners(l.owners, artists, crews) }));

  await upsertAll("labels", owned.map(({ slug, name, owners, genres, based_in, info_url, tracked }) => ({
    slug, name, genres, based_in, info_url,
    owner_name: owners.join(", ") || null,
    owner_artist_id: tracked[0]?.id ?? null,
    label_tier: INSTITUTIONS.has(slug) ? "institution" : null,
  })), "slug");

  const ids = new Map((await selectAll<{ id: string; slug: string }>("labels", "id,slug")).map((l) => [l.slug, l.id]));
  const roster = owned.flatMap((l) => l.tracked.map((a) => ({
    label_id: ids.get(l.slug)!, artist_id: a.id, relationship: "owner", release_count: null,
  })));
  await upsertAll("label_roster", roster, "label_id,artist_id");
  console.log(`${labels.length} labels, ${roster.length} owned by tracked artists`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
