import { fetchText } from "./http";

export interface Coordinates { lat: number; lng: number }

const cache = new Map<string, Coordinates | null>();

/** City-level coordinates from OpenStreetMap. fetchText keeps it under Nominatim's 1 request a second. */
export async function geocodeCity(city: string, country: string): Promise<Coordinates | null> {
  const key = `${city}|${country}`.toLowerCase();
  const known = cache.get(key);
  if (known !== undefined) return known;

  // Songkick adds abbreviations: "Los Angeles (LA)", "New York (NYC)".
  const params = new URLSearchParams({ city: city.replace(/\s*\([^)]*\)/g, ""), format: "json", limit: "1" });
  if (country) params.set("country", country);
  const [hit] = JSON.parse(await fetchText(
    `https://nominatim.openstreetmap.org/search?${params}`, { maxAgeHours: 24 * 90 })) as { lat: string; lon: string }[];
  const result = hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null;
  cache.set(key, result);
  return result;
}
