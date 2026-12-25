import type { Billing, GigType } from "../../src/lib/types";

// Checked against the venue names Songkick gives for the seeded artists' concerts.
// Festivals arrive already labelled, so this only sorts single shows.

/** Whole words only, so "Domaine" isn't "domain" and "Showcase" isn't "show". */
const words = (pattern: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, "iu");

const FESTIVAL = words("festival|fest|weekender");
/** Big rooms whose names don't say so, or say something else. */
const LARGE = words([
  "alexandra palace", "ally pally", "madison square garden", "msg", "td garden", "boston garden", "accor arena",
  "warehouse project", "depot mayfield", "mayfield depot", "drumsheds", "cow palace", "red rocks", "festival hall",
  "ziggo dome", "music media dome", "(?:kia|pne|vancouver|modigliani|mediolanum) forum", "music bowl",
  "hollywood bowl", "milton keynes bowl", "malkin bowl", "civic auditorium", "rady shell", "campo pequeno",
  "velodrom", "sphere", "zénith",
].join("|"));
const SMALL = words([
  "clubs?", "nightclub", "lounge", "bar", "ballroom", "theat(?:er|re)", "teatro", "hotel", "academy",
  "o2 forum kentish town", "auditorium", "studios?", "car park", "skatepark", "shady park", "space park",
  "observatory north park", "marquis park city", "park city live", "arena wien", "ibiza",
  "^castle$", "^the amphitheatre$", "de la warr pavilion", "national stadium",
].join("|"));
const STADIUM = words("stadium|estadio|estádio|stade|stadion|stadio|ballpark|petco park|wrigley field|parc olympique");
const ARENA = words([
  "[\\p{L}\\p{N}]*ar[eé]nas?", "the o2", "amphith?[eé]+[aâ]tre", "amphitheat(?:er|re)", "coliseum", "colosseum",
  "pavilion", "pavilhão", "[\\p{L}]*expo", "expositions?", "exhibition", "convention", "conference cent(?:er|re)", "messe",
  "palace of sports", "palacio de los deportes", "hala sportowa", "sportovní hala",
].join("|"));
const OUTDOOR = words([
  "park", "parkland", "parc", "parque", "parco", "domain", "domaine (?:national )?de", "racecourse", "raceway",
  "racetrack", "speedway", "hippodrome", "aut[oó]dromo", "airfield", "airport", "aerodrome", "showgrounds?",
  "fairgrounds?", "recinto ferial", "exhibition ground", "playing fields", "botanic(?:al)? gardens?", "castle",
  "farm", "estate", "common", "docklands", "brighton beach", "ranch", "polo club", "winery", "plages?", "campovolo", "open air", "summerstage", "recreatiedomein",
].join("|"));

/**
 * Outdoor sites hold arena-sized crowds. A long bill on one is a festival Songkick
 * has listed as a concert.
 */
export function inferGigType(eventName: string, venueName: string, lineupSize = 1): GigType {
  if (FESTIVAL.test(eventName)) return "festival";
  if (LARGE.test(venueName)) return "arena";
  if (words("polo club").test(venueName) || !SMALL.test(venueName)) {
    if (STADIUM.test(venueName)) return "stadium";
    if (OUTDOOR.test(venueName)) return lineupSize >= 10 ? "festival" : "arena";
    if (ARENA.test(venueName)) return "arena";
    if (FESTIVAL.test(venueName) || lineupSize >= 50) return "festival";
  }
  return "club";
}

const isAlphabetical = (names: string[]) =>
  names.every((n, i) => !i || names[i - 1].localeCompare(n, "en", { sensitivity: "base" }) <= 0);

/**
 * Billing from Songkick's lineup order, only where that order means something.
 * Concerts: the first act is the one Songkick labels "Headliner". Acts the listing leaves
 * out of its billed names are support, and anything in between can't be told apart.
 * Festivals: always null. Songkick sorts those lineups by the artists' popularity on
 * Songkick (Shakira comes second at Coachella 2024), not by the poster.
 */
export function inferBilling(
  kind: "concert" | "festival", lineup: string[], position: number | null, billedWith: number | null,
): Billing | null {
  if (kind === "festival" || !position) return null;
  // An alphabetical bill has no headliner slot.
  if (position === 1) return lineup.length >= 4 && isAlphabetical(lineup) ? null : "headliner";
  return billedWith != null && position > billedWith + 1 ? "support" : null;
}
