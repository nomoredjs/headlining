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

async function fromWikidata(name: string): Promise<string | null> {
  const api = "https://www.wikidata.org/w/api.php?format=json&";
  const search = JSON.parse(await fetchText(
    `${api}action=wbsearchentities&language=en&type=item&limit=5&search=${encodeURIComponent(name)}`));
  const ids: string[] = (search.search ?? []).map((r: { id: string }) => r.id);
  if (!ids.length) return null;
  const { entities } = JSON.parse(await fetchText(
    `${api}action=wbgetentities&props=claims|labels&languages=en&ids=${ids.join("|")}`));
  for (const id of ids) {
    const songkick = entities?.[id]?.claims?.P3478?.[0]?.mainsnak?.datavalue?.value;
    if (songkick && foldName(entities[id].labels?.en?.value ?? "") === foldName(name)) return songkick;
  }
  return null;
}

export async function resolveSongkickId(name: string): Promise<string | null> {
  const known = (await load())[foldName(name)];
  if (known) return Object.entries(known).sort((a, b) => b[1] - a[1])[0][0];
  try {
    return await fromWikidata(name);
  } catch (err) {
    console.warn(`  Wikidata lookup failed: ${(err as Error).message}`);
    return null;
  }
}
