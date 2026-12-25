import { promises as fs } from "node:fs";
import path from "node:path";
import { fetchText } from "./http";
import type { SongkickPerformer } from "./songkick";

// Finds an artist's Songkick ID without anyone looking it up. Every lineup we read
// links its performers to their Songkick pages, so each scrape grows this directory.
// Wikidata covers artists who haven't shared a lineup with anyone we track yet.

const FILE = path.join(process.cwd(), "data", "songkick-directory.json");
type Directory = Record<string, Record<string, number>>; // folded name -> id -> sightings

export const foldName = (name: string): string =>
  name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/\((oz|au|uk|us|de|fr|nl|it|se|dj)\)/g, "").replace(/^the /, "")
    .replace(/[^\p{L}\p{N}&]+/gu, "");

let directory: Directory | undefined;

async function load(): Promise<Directory> {
  if (!directory) {
    try {
      directory = JSON.parse(await fs.readFile(FILE, "utf8")) as Directory;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
      directory = {};
    }
  }
  return directory;
}

export async function recordPerformers(performers: SongkickPerformer[]): Promise<void> {
  const dir = await load();
  for (const { name, id } of performers) {
    const key = foldName(name);
    if (!key || !id) continue;
    (dir[key] ??= {})[id] = (dir[key][id] ?? 0) + 1;
  }
}

export async function saveDirectory(): Promise<void> {
  const dir = await load();
  const lines = Object.keys(dir).sort().map((k) => `${JSON.stringify(k)}:${JSON.stringify(dir[k])}`);
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, `{\n${lines.join(",\n")}\n}\n`);
}

const ELECTRONIC = /\b(dj|disc jockey|electronic|house|techno)\b/i;

async function fromWikidata(name: string): Promise<string | null> {
  const query = `SELECT DISTINCT ?id ?about WHERE {
    VALUES ?name { ${JSON.stringify(name)}@en ${JSON.stringify(name)}@mul }
    ?item rdfs:label|skos:altLabel ?name; wdt:P3478 ?id; schema:description ?about.
    FILTER(LANG(?about) = "en") }`;
  const { results } = JSON.parse(await fetchText(
    `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`));
  const rows = results.bindings as { id: { value: string }; about: { value: string } }[];
  const ids = new Set(rows.filter((r) => ELECTRONIC.test(r.about.value)).map((r) => r.id.value));
  return ids.size === 1 ? [...ids][0] : null;
}

/** Null when the evidence is thin or split between namesakes. A wrong ID is worse than none. */
export async function resolveSongkickId(name: string): Promise<string | null> {
  const known = Object.entries((await load())[foldName(name)] ?? {}).sort((a, b) => b[1] - a[1]);
  const [best, next] = known;
  if (best && best[1] >= 2 && best[1] >= 3 * (next?.[1] ?? 0)) return best[0];
  if (next) return null;
  try {
    const id = await fromWikidata(name);
    return !best || best[0] === id ? id : null;
  } catch (err) {
    console.warn(`  Wikidata lookup failed: ${(err as Error).message}`);
    return null;
  }
}
