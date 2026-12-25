// Groups districts and suburbs under the city people would name.
// Applied when displaying or aggregating. Stored gig rows keep the original.

// Names shared with a city elsewhere (Richmond, Kings Cross, San Antonio) are left alone.
const GROUPS: Record<string, string[]> = {
  Ibiza: ["platja d'en bossa", "playa d'en bossa", "sant josep de sa talaia", "sant jordi", "sant jordi de ses salines",
    "eivissa", "ibiza town", "sant antoni de portmany", "sant antoni", "sant rafel", "sant rafael de sa creu",
    "san rafael", "puerto de san miguel", "santa eularia des riu", "sant joan de labritja"],
  "New York": ["brooklyn", "manhattan", "queens", "bronx", "new york city", "nyc", "flushing", "corona"],
  "Los Angeles": ["hollywood", "west hollywood", "east los angeles"],
  London: ["shoreditch", "hackney", "brixton", "dalston", "peckham", "clapham", "greenwich", "brentford",
    "kentish town", "camden town", "barking"],
  Berlin: ["kreuzberg", "friedrichshain", "mitte", "prenzlauer berg"],
  Miami: ["wynwood", "south beach", "miami beach"],
  Sydney: ["moore park", "parramatta", "coogee", "darlinghurst", "rozelle", "north sydney"],
  Melbourne: ["saint kilda", "st kilda", "flemington", "ascot vale", "port melbourne", "west melbourne",
    "northcote", "docklands", "moonee ponds"],
  Brisbane: ["fortitude valley"],
  Perth: ["claremont"],
};

const LOOKUP = new Map(
  Object.entries(GROUPS).flatMap(([city, names]) => names.map((n) => [n, city] as const)),
);

const fold = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/’/g, "'").toLowerCase().trim();

export function normalizeCity(city: string): string {
  // Songkick writes "Los Angeles (LA)" and "New York (NYC)".
  const plain = city.replace(/\s*\([^)]*\)\s*$/, "").trim() || city.trim();
  return LOOKUP.get(fold(plain)) ?? plain;
}
