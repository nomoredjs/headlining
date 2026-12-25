import * as cheerio from "cheerio";
import { foldName } from "./artist-directory";

// 19hz.info: hand-kept calendars of electronic events for US and Canadian regions. Upcoming only.

export interface Region { page: string; state: string; country: "US" | "Canada" }
export const REGIONS: Region[] = [
  ...Object.entries({
    Atlanta: "GA", BayArea: "CA", CHI: "IL", DC: "DC", Denver: "CO", Detroit: "MI", Iowa: "IA", LosAngeles: "CA",
    Massachusetts: "MA", Miami: "FL", ORE: "OR", Phoenix: "AZ", Seattle: "WA", Texas: "TX",
  }).map(([page, state]) => ({ page, state, country: "US" as const })),
  { page: "BC", state: "BC", country: "Canada" },
  { page: "Toronto", state: "ON", country: "Canada" },
];
export const regionUrl = (r: Region) => `https://19hz.info/eventlisting_${r.page}.php`;

export interface Listing { date: string; title: string; venue: string; city: string; state: string | null; acts: string[] }

const SEPARATOR = /\s+(?:b[2-4]b|f2f|vs\.?|w\/|with|ft\.?|feat\.?|featuring|presents?|pres\.?|and|x|-|–)\s+|\s*[:,/|+;]\s*|\s+w\/\s*/i;

/** The names in a title. Event titles come along too, so callers match against known artists. */
export function actsIn(title: string): string[] {
  return title.replace(/\s*\((?:[^()]*)\)/g, "").split(SEPARATOR)
    .map((s) => s.replace(/\s+(?:presents?|pres\.?)$/i, "").trim()).filter(Boolean);
}

export function parseListings(html: string): Listing[] {
  const $ = cheerio.load(html);
  const listings: Listing[] = [];
  $("tr").each((_, tr) => {
    const cells = $(tr).children("td");
    const date = cells.last().text().trim().match(/^(20\d\d)\/(\d\d)\/(\d\d)$/);
    // "Title @ Venue (City)". Some titles hold an @ of their own, so the last one counts.
    const text = cells.eq(1).text().replace(/\(#\d+\|(.+?)#\)/g, "$1").replace(/\s+/g, " ").trim();
    const m = text.match(/^(.+) @ (.+?)\s*\(([^()]+)\)$/);
    if (!date || !m) return;
    const [city, state] = m[3].split(/,\s*/);
    const title = m[1].trim();
    listings.push({
      date: date.slice(1).join("-"), title, venue: m[2].trim(), city: city.trim(),
      state: /^[A-Z]{2}$/.test(state ?? "") ? state : null, acts: actsIn(title),
    });
  });
  return listings;
}

/** Album playbacks and tribute nights name an artist who isn't there. */
const ABSENT = /\b(?:listening|tribute|afterparty for|album (?:night|party)|inspired by|salute to)\b/i;

export const plays = (listing: Listing, artist: string): boolean =>
  !ABSENT.test(listing.title) && listing.acts.some((a) => foldName(a) === foldName(artist));
