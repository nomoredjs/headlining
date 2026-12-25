// Fills co_artists and lineup size on festival gigs from each festival's own Songkick page.
// One page covers every tracked artist who played it. Finished festivals are skipped, so it
// can be stopped and re-run. Upcoming ones are read again because their lineups still grow.
//   npx tsx --env-file=.env.local scripts/enrich-lineups.ts dom-dolla | --all  [--limit N]
import { foldName, recordPerformers, saveDirectory } from "./lib/artist-directory";
import { fetchText, HttpError } from "./lib/http";
import { parseFestival } from "./lib/songkick";
import { getSupabase, getTargets, selectAll, type ScriptArtist } from "./lib/supabase";

interface FestivalGig {
  id: string;
  artist_id: string;
  date: string;
  event_name: string | null;
  source_id: string;
  source_url: string;
  venue_lat: number | null;
  lineup_size: number | null;
}

const argv = process.argv.slice(2);
const limitAt = argv.indexOf("--limit");
const limit = limitAt < 0 ? Infinity : Number(argv.splice(limitAt, 2)[1]);
if (!(limit > 0)) throw new Error("--limit needs a positive number");
const today = new Date().toISOString().slice(0, 10);

async function enrich(gigs: FestivalGig[], artists: Map<string, ScriptArtist>): Promise<number> {
  const { date, source_url } = gigs[0];
  const { performers, lat, lng } = parseFestival(
    await fetchText(source_url, { maxAgeHours: date < today ? 24 * 90 : 24 }));
  if (!performers.length) throw new Error(`no lineup on ${source_url}`);
  await recordPerformers(performers);

  for (const gig of gigs) {
    const artist = artists.get(gig.artist_id)!;
    const index = performers.findIndex((p) =>
      (p.id && p.id === artist.songkick_id) || foldName(p.name) === foldName(artist.name));
    const { error } = await getSupabase().from("gigs").update({
      co_artists: [...new Set(performers.filter((_, i) => i !== index).map((p) => p.name))],
      // Page order is Songkick popularity, not billing. See inferBilling.
      lineup_position: index < 0 || performers.length < 2 ? null : index + 1,
      lineup_size: performers.length,
      ...(gig.venue_lat == null && lat != null ? { venue_lat: lat, venue_lng: lng } : {}),
    }).eq("id", gig.id);
    if (error) throw new Error(error.message);
  }
  return performers.length;
}

async function main() {
  const targets = new Set((await getTargets(argv)).map((a) => a.id));
  const artists = new Map((await getTargets(["--all"])).map((a) => [a.id, a]));
  const rows = await selectAll<FestivalGig>("gigs",
    "id,artist_id,date,event_name,source_id,source_url,venue_lat,lineup_size", { source: "songkick" });

  const festivals = new Map<string, FestivalGig[]>();
  for (const g of rows) {
    if (g.source_url.includes("/festivals/")) festivals.set(g.source_id, [...(festivals.get(g.source_id) ?? []), g]);
  }
  const isNew = (gigs: FestivalGig[]) => gigs.some((g) => g.lineup_size == null);
  const pending = [...festivals.values()]
    .filter((gigs) => gigs.some((g) => targets.has(g.artist_id)) && (isNew(gigs) || gigs[0].date >= today))
    .sort((a, b) => Number(isNew(b)) - Number(isNew(a)) || b.length - a.length || b[0].date.localeCompare(a[0].date));
  const queue = pending.slice(0, limit);
  console.log(`${pending.length} festivals to read, taking ${queue.length}`);

  let failed = 0;
  for (const [i, gigs] of queue.entries()) {
    const label = `${i + 1}/${queue.length} ${gigs[0].event_name} ${gigs[0].date}`;
    try {
      console.log(`${label}: ${await enrich(gigs, artists)} acts, ${gigs.length} tracked`);
    } catch (err) {
      if (err instanceof HttpError && [403, 429].includes(err.status)) throw err;
      failed++;
      console.error(`${label}: failed, ${(err as Error).message}`);
    }
    if (i % 50 === 49) await saveDirectory();
  }
  await saveDirectory();
  console.log(`Done: ${queue.length - failed} read, ${failed} failed, ${pending.length - queue.length} left`);
  if (failed) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
