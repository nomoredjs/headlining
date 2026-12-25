import { fetchText } from "./http";

export interface Coordinates { lat: number; lng: number }

const cache = new Map<string, Coordinates | null>();

async function search(query: Record<string, string>): Promise<Coordinates | null> {
  const params = new URLSearchParams({ ...query, format: "json", limit: "1" });
  const [hit] = JSON.parse(await fetchText(
    `https://nominatim.openstreetmap.org/search?${params}`, { maxAgeHours: 24 * 90 })) as { lat: string; lon: string }[];
  return hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null;
}

/** City-level coordinates from OpenStreetMap. fetchText keeps it under Nominatim's 1 request a second. */
export async function geocodeCity(city: string, country: string, region = ""): Promise<Coordinates | null> {
  const key = `${city}|${region}|${country}`.toLowerCase();
  const known = cache.get(key);
  if (known !== undefined) return known;

  // Songkick adds abbreviations: "Los Angeles (LA)", "New York (NYC)".
  const name = city.replace(/\s*\([^)]*\)/g, "");
  const result =
    await search({ city: name, ...(region && { state: region }), ...(country && { country }) }) ??
    // Islands and regions such as Bali or Tenerife aren't cities, but a plain search finds them.
    await search({ q: [name, region, country].filter(Boolean).join(", ") });
  cache.set(key, result);
  return result;
}
