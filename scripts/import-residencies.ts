// Club residencies Songkick misses, from the dates the clubs publish (data/seed/residencies.json).
//   npx tsx --env-file=.env.local scripts/import-residencies.ts solomun | --all  [--dry-run]
import { residencyNights } from "./lib/residencies";
import { getTargets } from "./lib/supabase";
import { syncGigs } from "./lib/sync-gigs";

const dryRun = process.argv.includes("--dry-run");

async function main() {
  let total = 0;
  for (const artist of await getTargets()) {
    const nights = residencyNights(artist.slug, artist.id);
    // The list is the whole truth for this source, so a night taken off it goes.
    const { rows, fresh, dropped, known } = await syncGigs(artist.id, "residency", nights, { dryRun, mayDrop: () => true });
    if (nights.length || dropped) {
      console.log(`${artist.name}: ${rows.length} residency nights (${fresh} new, ${known} already on Songkick, ${dropped} removed)`);
    }
    total += fresh;
  }
  console.log(`${total} new nights${dryRun ? " (dry run, nothing saved)" : ""}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
