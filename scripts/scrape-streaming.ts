// Spotify, SoundCloud and Songkick audience numbers.
//   npx tsx --env-file=.env.local scripts/scrape-streaming.ts dom-dolla
//   npx tsx --env-file=.env.local scripts/scrape-streaming.ts --all
// Accounts are listed in data/streaming-accounts.json. A null there means none was confirmed.
import { readFileSync } from "node:fs";
import { fetchText, HttpError } from "./lib/http";
import {
  parseListeners, parseSongkickFollowers, parseSongs, parseSoundcloud, parseSpotifyPage, sameArtist,
  type Listeners, type Songs,
} from "./lib/streaming";
import { getSupabase, getTargets, upsertAll, type ScriptArtist } from "./lib/supabase";

const TOP_TRACKS = 10;
const LISTENER_PAGES = 11;

const accounts: Record<string, { spotify: string | null; soundcloud: string | null }> =
  JSON.parse(readFileSync("data/streaming-accounts.json", "utf8"));

let failures = 0;

/** A page that is missing or down leaves its numbers empty and doesn't stop the run. */
async function read<T>(url: string, parse: (html: string) => T): Promise<T | null> {
  try {
    return parse(await fetchText(url));
  } catch (err) {
    if (!(err instanceof HttpError && err.status === 404)) failures++;
    console.warn(`  ${(err as Error).message}`);
    return null;
  }
}

/** Reads the ranking only as far down as needed to find everyone. */
async function loadListeners(ids: Set<string>): Promise<Map<string, Listeners>> {
  const found = new Map<string, Listeners>();
  for (let page = 1; page <= LISTENER_PAGES && found.size < ids.size; page++) {
    const rows = await read(`https://kworb.net/spotify/listeners${page === 1 ? "" : page}.html`, parseListeners);
    for (const [id, row] of rows ?? []) if (ids.has(id)) found.set(id, row);
  }
  return found;
}

function confirmed<T extends { artist: string }>(page: T | null, artist: ScriptArtist, source: string): T | null {
  if (!page || sameArtist(page.artist, artist.name)) return page;
  failures++;
  console.warn(`  ${source} page belongs to "${page.artist}", skipped`);
  return null;
}

async function scrape(artist: ScriptArtist, ranking: Map<string, Listeners>) {
  const { spotify, soundcloud } = accounts[artist.slug] ?? { spotify: null, soundcloud: null };
  const [songs, sc, songkick] = await Promise.all([
    spotify ? read(`https://kworb.net/spotify/artist/${spotify}_songs.html`, parseSongs) : null,
    soundcloud ? read(`https://soundcloud.com/${soundcloud}`, parseSoundcloud) : null,
    artist.songkick_id ? read(`https://www.songkick.com/artists/${artist.songkick_id}`, parseSongkickFollowers) : null,
  ]);
  const listed = spotify ? ranking.get(spotify) : undefined;
  const page = spotify && !listed
    ? confirmed(await read(`https://open.spotify.com/artist/${spotify}`, parseSpotifyPage), artist, "Spotify") : null;
  return {
    spotify, soundcloud, songkick,
    songs: confirmed<Songs>(songs, artist, "kworb"),
    followers: confirmed(sc, artist, "SoundCloud")?.followers ?? null,
    monthly: listed?.monthly ?? page?.monthly ?? null,
    peak: listed?.peak ?? null,
  };
}

/** Drops nulls, so a source that failed today doesn't erase what an earlier run stored. */
const known = (row: Record<string, unknown>) => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null));

async function save(artist: ScriptArtist, r: Awaited<ReturnType<typeof scrape>>) {
  const db = getSupabase();
  const total = r.songs?.total ?? null;
  const update = known({
    spotify_id: r.spotify,
    spotify_url: r.spotify && `https://open.spotify.com/artist/${r.spotify}`,
    soundcloud_url: r.soundcloud && `https://soundcloud.com/${r.soundcloud}`,
    spotify_monthly_listeners: r.monthly, total_streams: total, soundcloud_followers: r.followers,
  });
  if (Object.keys(update).length) {
    const { error } = await db.from("artists").update(update).eq("id", artist.id);
    if (error) throw new Error(`artists: ${error.message}`);
  }
  const stats = known({
    monthly_listeners: r.monthly, peak_listeners: r.peak, total_streams: total, daily_streams: r.songs?.daily ?? null,
    streams_as_of: r.songs?.asOf ?? null, soundcloud_followers: r.followers, songkick_followers: r.songkick,
  });
  if (Object.keys(stats).length) {
    const date = new Date().toISOString().slice(0, 10);
    await upsertAll("audience_stats", [{ artist_id: artist.id, date, ...stats }], "artist_id,date");
  }
  const tracks = r.songs?.tracks.slice(0, TOP_TRACKS) ?? [];
  if (tracks.length) {
    await upsertAll("top_tracks", tracks.map((t, i) => ({
      artist_id: artist.id, position: i + 1, spotify_id: t.spotifyId, title: t.title,
      streams: t.streams, daily_streams: t.daily, is_feature: t.isFeature,
    })), "artist_id,position");
    const { error } = await db.from("top_tracks").delete().eq("artist_id", artist.id).gt("position", tracks.length);
    if (error) throw new Error(`top_tracks: ${error.message}`);
  }
}

async function main() {
  const targets = await getTargets();
  const ranking = await loadListeners(new Set(targets.flatMap((a) => accounts[a.slug]?.spotify ?? [])));
  // fetchText spaces out requests per site, so artists can run side by side.
  const queue = [...targets];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let artist = queue.shift(); artist; artist = queue.shift()) {
      try {
        const r = await scrape(artist, ranking);
        await save(artist, r);
        const show = (n: number | null | undefined) => (n ?? null) === null ? "-" : n!.toLocaleString("en-US");
        console.log(`${artist.slug}: ${show(r.monthly)} monthly, ${show(r.songs?.total)} streams, ` +
          `${show(r.followers)} SoundCloud, ${show(r.songkick)} Songkick`);
      } catch (err) {
        failures++;
        console.error(`${artist.slug}: ${(err as Error).message}`);
      }
    }
  }));
  if (failures) {
    console.error(`${failures} problem(s)`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
