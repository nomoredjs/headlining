// Bio facts for the profile header, from Wikipedia and Wikidata: real name, origin,
// birth date, labels, genres, Grammy and ARIA record, Instagram handle.
// Streaming numbers come from scrape-streaming.ts.
//   npx tsx --env-file=.env.local scripts/scrape-artist-meta.ts dom-dolla | --all  [--dry-run]
import instagram from "../data/seed/instagram.json";
import { foldName } from "./lib/artist-directory";
import { getSupabase, getTargets, selectAll, type ScriptArtist } from "./lib/supabase";
import {
  fetchPlace, fetchWikidata, findArticle, findSubArticle, parseAwards, parseIdentity, summarizeAwards,
  type Identity, type WikidataFacts,
} from "./lib/wikipedia";

const dryRun = process.argv.includes("--dry-run");
const OTHER_LANGUAGES = ["de", "fr", "pl"];
const MAX_GENRES = 4;

interface Current { id: string; origin: string | null; genres: string[] | null }

const DEMONYMS: Record<string, RegExp> = {
  Australia: /Australian/, Belgium: /Belgian/, Brazil: /Brazilian/, France: /French/, Germany: /German/,
  Italy: /Italian/, Netherlands: /Dutch/, Poland: /Polish/, "South Africa": /South African/,
  "South Korea": /Korean/, Spain: /Spanish/, Sweden: /Swedish/, UK: /British|English|Welsh|Scottish/, US: /American/,
};

const countryOf = (place: string) => place.split(", ").pop()!;

/** A more specific origin than the one we have, unless the source contradicts ours outright. */
export function chooseOrigin(current: string | null, places: string[], lead: string): string | null {
  const cities = places.filter((p) => p.includes(", "));
  if (!current) return cities[0] ?? places[0] ?? null;
  if (current.includes("/") || current.includes(", ")) return null;
  const match = cities.find((p) => countryOf(p) === current);
  if (match) return match;
  const contradicted = DEMONYMS[current] && !DEMONYMS[current].test(lead)
    && cities[0] && DEMONYMS[countryOf(cities[0])]?.test(lead);
  return contradicted ? cities[0] : null;
}

const labelKey = (name: string) => foldName(name.replace(/\b(records?|recordings|music|digital)\b/gi, ""));

/** The current label if the source or our labels table says which one that is. */
export function chooseLabel(labels: Identity["labels"], owned: string[]): string | null {
  const current = labels.filter((l) => l.current);
  if (current.length) return current.map((l) => l.name).join(" / ");
  const keys = new Set(owned.map(labelKey));
  return labels.find((l) => keys.has(labelKey(l.name)))?.name ?? (labels.length === 1 ? labels[0].name : null);
}

/** Keeps our genres first and adds only genres already used elsewhere on the site. */
export function mergeGenres(current: string[], found: string[], vocabulary: Map<string, string>): string[] {
  const merged = [...current];
  for (const genre of found) {
    const known = vocabulary.get(foldName(genre.replace(/ music$/i, "")));
    if (known && !merged.includes(known) && merged.length < MAX_GENRES) merged.push(known);
  }
  return merged;
}

async function scrape(artist: ScriptArtist, now: Current, vocabulary: Map<string, string>, owned: string[]) {
  const page = await findArticle(artist.name, artist.wikipedia_slug);
  // Without an English article, one in another language still leads to the right Wikidata entry.
  let foreign = null;
  for (const lang of page ? [] : OTHER_LANGUAGES) foreign ??= await findArticle(artist.name, null, lang);

  const wikidataId = (page ?? foreign)?.wikidataId;
  let facts: WikidataFacts | null = null;
  try {
    if (wikidataId) facts = await fetchWikidata(wikidataId);
  } catch (err) {
    console.warn(`  Wikidata skipped: ${(err as Error).message}`);
  }

  const identity = page ? parseIdentity(page.$, artist.name) : null;
  const places = identity?.places ?? [];
  if (!places.length && facts?.birthplaceId) {
    const place = await fetchPlace(facts.birthplaceId).catch(() => null);
    if (place) places.push(place);
  }
  const awardsPage = page && await findSubArticle(page, artist.name, "awards");
  const awards = page ? [...parseAwards(page.$), ...(awardsPage ? parseAwards(awardsPage.$) : [])] : [];
  const genres = mergeGenres(now.genres ?? [], identity?.genres ?? [], vocabulary);
  // Counts in data/seed/instagram.json are newer than Wikidata's, which also sometimes lists the
  // account of an earlier alias.
  const kept = instagram.accounts.find((a) => a.artist === artist.slug);
  const handle = kept ? undefined : facts?.instagram;
  const oldAlias = !!handle && !!identity?.aliases.some((a) => foldName(a) === foldName(handle));

  const found = {
    wikipedia_slug: page?.slug ?? null,
    real_name: identity?.realName ?? null,
    origin: chooseOrigin(now.origin, places, identity?.lead ?? ""),
    born: identity?.born ?? facts?.born ?? null,
    label: identity ? chooseLabel(identity.labels, owned) : null,
    labels: identity?.labels.length ? identity.labels.map((l) => l.name) : null,
    genres: genres.length > (now.genres?.length ?? 0) ? genres : null,
    grammy: page ? summarizeAwards(page.$, awards, "grammy") : null,
    aria: page ? summarizeAwards(page.$, awards, "aria") : null,
    instagram: kept?.handle ?? (oldAlias ? null : handle ?? null),
    instagram_followers: kept?.followers ?? (oldAlias ? null : facts?.instagramFollowers ?? null),
  };
  const changes = Object.fromEntries(Object.entries(found).filter(([, v]) => v !== null));
  console.log(`${artist.name}: ${Object.keys(changes).length ? JSON.stringify(changes) : "nothing found"}`);
  if (found.origin && now.origin && !found.origin.endsWith(now.origin)) {
    console.warn(`  Origin changed from ${now.origin} to ${found.origin}`);
  }
  if (dryRun || !Object.keys(changes).length) return;

  const { error } = await getSupabase().from("artists")
    .update({ ...changes, updated_at: new Date().toISOString() }).eq("id", artist.id);
  if (error) throw new Error(error.message);
}

async function main() {
  const targets = await getTargets();
  const all = new Map((await selectAll<Current>("artists", "id,origin,genres")).map((a) => [a.id, a]));
  const vocabulary = new Map([...all.values()].flatMap((a) => a.genres ?? []).map((g) => [foldName(g), g]));
  const labels = await selectAll<{ name: string; owner_artist_id: string | null }>("labels", "name,owner_artist_id");

  const failed: string[] = [];
  for (const artist of targets) {
    try {
      const owned = labels.filter((l) => l.owner_artist_id === artist.id).map((l) => l.name);
      await scrape(artist, all.get(artist.id)!, vocabulary, owned);
    } catch (err) {
      console.error(`${artist.name}: failed: ${(err as Error).message}`);
      failed.push(artist.slug);
    }
  }
  if (failed.length) {
    console.error(`\nFailed: ${failed.join(", ")}`);
    process.exitCode = 1;
  }
}

if (process.argv[1]?.endsWith("scrape-artist-meta.ts")) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
