// Discographies from Wikipedia: albums, EPs, singles and remixes with peaks,
// certifications and awards.
//   npx tsx --env-file=.env.local scripts/scrape-releases.ts dom-dolla | --all  [--dry-run]
import { getSupabase, getTargets, selectAll, upsertAll, type ScriptArtist } from "./lib/supabase";
import { findArticle, findSubArticle, parseAwards, parseIdentity, parseReleases } from "./lib/wikipedia";

const dryRun = process.argv.includes("--dry-run");
const SOURCE = "wikipedia";

async function scrape(artist: ScriptArtist): Promise<number> {
  const page = await findArticle(artist.name, artist.wikipedia_slug);
  if (!page) {
    console.log(`${artist.name}: no English Wikipedia article`);
    return 0;
  }
  const awardsPage = await findSubArticle(page, artist.name, "awards");
  const awards = [...parseAwards(page.$), ...(awardsPage ? parseAwards(awardsPage.$) : [])];
  const labels = parseIdentity(page.$, artist.name).labels.map((l) => l.name);

  const own = await findSubArticle(page, artist.name, "discography");
  const releases = own
    ? parseReleases(own.$, artist.name, { whole: true, awards, labels })
    : parseReleases(page.$, artist.name, { awards, labels });
  console.log(`${artist.name}: ${releases.length} releases (${(own ?? page).slug})`);
  if (dryRun || !releases.length) return releases.length;

  await upsertAll("releases", releases.map((r) => ({ ...r, artist_id: artist.id, source: SOURCE })), "artist_id,title");

  // Titles this script saved before but no longer finds were renamed or removed at the source.
  const titles = new Set(releases.map((r) => r.title));
  const stale = (await selectAll<{ id: string; title: string }>("releases", "id,title", { artist_id: artist.id, source: SOURCE }))
    .filter((r) => !titles.has(r.title)).map((r) => r.id);
  for (let i = 0; i < stale.length; i += 50) {
    const { error } = await getSupabase().from("releases").delete().in("id", stale.slice(i, i + 50));
    if (error) throw new Error(`releases: ${error.message}`);
  }
  return releases.length;
}

async function main() {
  const failed: string[] = [];
  let total = 0;
  for (const artist of await getTargets()) {
    try {
      total += await scrape(artist);
    } catch (err) {
      console.error(`${artist.name}: failed: ${(err as Error).message}`);
      failed.push(artist.slug);
    }
  }
  console.log(`\n${total} releases${dryRun ? " (dry run, nothing saved)" : ""}`);
  if (failed.length) {
    console.error(`Failed: ${failed.join(", ")}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
