import { parse } from "csv-parse/sync";
import { foldName } from "./artist-directory";

export interface LabelRow {
  slug: string;
  name: string;
  owners: string[];
  genres: string[];
  based_in: string | null;
  info_url: string | null;
}

// Misspellings in seed-labels.csv that would otherwise hide the owner.
const TYPOS: Record<string, string> = {
  "Chalotte de Witte": "Charlotte de Witte",
  "Reiner Zonneveld": "Reinier Zonneveld",
};

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const slugify = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function parseLabels(csv: string): LabelRow[] {
  const rows: string[][] = parse(csv);
  const header = rows.findIndex((r) => r[1] === "Record Label");
  if (header < 0) throw new Error('No "Record Label" header row in the CSV');

  const taken = new Set<string>();
  return rows.slice(header + 1).flatMap(([, rawName, owner, genre, basedIn, url]) => {
    // Notes sit on their own line under the name, e.g. "Ismus\n(KNTXT sublabel)".
    const name = clean(rawName.replace(/\n\s*\(.*\)/, ""));
    if (!name) return [];
    const based_in = clean(basedIn) || null;
    // Two different labels are called Lighthouse Records, so the second gets its country.
    let slug = slugify(name);
    if (taken.has(slug)) slug = slugify(`${name} ${based_in ?? ""}`);
    if (!slug || taken.has(slug)) throw new Error(`No unique slug for label "${name}"`);
    taken.add(slug);

    return [{
      slug, name, based_in,
      // "DJ Collective (Various Artsits)" and "Various Artists" mean there is no single owner.
      owners: /various art/i.test(owner) ? [] :
        owner.split(/[,\n]/).map(clean).filter(Boolean).map((o) => TYPOS[o] ?? o),
      genres: genre.split("+").map(clean).filter(Boolean),
      info_url: clean(url) || null,
    }];
  });
}

export interface Crew { slug: string; name: string; label: string; members: string[] }

/**
 * Tracked artists who own the label. A label owned by members of a tracked group belongs
 * to that group, with membership taken from data/seed/crews.json (&ME -> Keinemusik).
 */
export function matchOwners<T extends { name: string }>(owners: string[], artists: T[], crews: Crew[]): T[] {
  const names = new Set(owners.map(foldName));
  for (const crew of crews) if (crew.members.some((m) => names.has(foldName(m)))) names.add(foldName(crew.name));
  return artists.filter((a) => names.has(foldName(a.name)));
}
