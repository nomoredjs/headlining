// Groups districts and suburbs under the city people would name.
// Applied when displaying or aggregating. Stored gig rows keep the original.

const GROUPS: Record<string, string[]> = {
  Ibiza: ["platja d'en bossa", "sant josep de sa talaia", "sant jordi de ses salines", "eivissa",
    "ibiza town", "sant antoni de portmany", "sant antoni", "sant rafel", "sant rafael de sa creu",
    "san rafael", "puerto de san miguel", "santa eularia des riu"],
  "New York": ["brooklyn", "manhattan", "queens", "bronx", "new york city", "nyc", "flushing"],
  "Los Angeles": ["hollywood", "west hollywood", "east los angeles"],
  London: ["shoreditch", "hackney", "brixton", "dalston", "peckham"],
  Berlin: ["kreuzberg", "friedrichshain", "mitte", "prenzlauer berg"],
  Miami: ["wynwood", "south beach", "miami beach"],
  Sydney: ["moore park"],
};

const LOOKUP = new Map(
  Object.entries(GROUPS).flatMap(([city, names]) => names.map((n) => [n, city] as const)),
);

const fold = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/’/g, "'").toLowerCase().trim();

export const normalizeCity = (city: string): string => LOOKUP.get(fold(city)) ?? city.trim();
