import * as cheerio from "cheerio";

// Parsers for the public pages behind the streaming numbers:
//   kworb.net       exact Spotify monthly listeners and per-track stream counts
//   open.spotify.com rounded monthly listeners, for artists kworb doesn't list
//   soundcloud.com  followers
//   songkick.com    people tracking the artist's shows

const count = (text: string): number | null => {
  const digits = text.replace(/,/g, "").trim();
  return /^\d+$/.test(digits) ? Number(digits) : null;
};

export interface Listeners { monthly: number; peak: number | null }

/** One page of kworb's listeners ranking, keyed by Spotify artist ID. */
export function parseListeners(html: string): Map<string, Listeners> {
  const $ = cheerio.load(html);
  // Later pages have no "Peak" rank column, so columns are found by heading.
  const heads = $("thead th").toArray().map((th) => $(th).text().trim());
  const [listeners, peak] = [heads.indexOf("Listeners"), heads.indexOf("PkListeners")];
  const out = new Map<string, Listeners>();
  $("tbody tr").each((_, tr) => {
    const id = $(tr).find("a").attr("href")?.match(/artist\/(\w+)_songs/)?.[1];
    const cells = $(tr).find("td");
    const monthly = count(cells.eq(listeners).text());
    if (id && monthly !== null) out.set(id, { monthly, peak: peak < 0 ? null : count(cells.eq(peak).text()) });
  });
  return out;
}

export interface Track { spotifyId: string; title: string; streams: number; daily: number | null; isFeature: boolean }
export interface Songs { artist: string; asOf: string | null; total: number | null; daily: number | null; tracks: Track[] }

/** An artist's kworb songs page. Tracks come most streamed first. */
export function parseSongs(html: string): Songs {
  const $ = cheerio.load(html);
  // The summary table's first number column is the total, guest appearances included.
  const summary = (label: string) => {
    const row = $("tr").filter((_, tr) => $(tr).children().first().text().trim() === label).first();
    return row.length ? count(row.children().eq(1).text()) : null;
  };
  const tracks = $('a[href*="open.spotify.com/track/"]').toArray().flatMap((a): Track[] => {
    const cells = $(a).closest("tr").find("td");
    const streams = count(cells.eq(1).text());
    const spotifyId = $(a).attr("href")!.match(/track\/(\w+)/)?.[1];
    if (streams === null || !spotifyId) return [];
    return [{
      spotifyId, title: $(a).text().trim(), streams, daily: count(cells.eq(2).text()),
      isFeature: cells.eq(0).text().trim().startsWith("*"),
    }];
  });
  return {
    artist: $("title").text().replace(/ - Spotify Top Songs$/, "").trim(),
    asOf: html.match(/Last updated: (\d{4})\/(\d\d)\/(\d\d)/)?.slice(1).join("-") ?? null,
    total: summary("Streams"),
    daily: summary("Daily"),
    tracks: tracks.sort((a, b) => b.streams - a.streams),
  };
}

/** Reads "Artist · 227.9K monthly listeners." from an artist's Spotify page. */
export function parseSpotifyPage(html: string): { artist: string; monthly: number | null } {
  const $ = cheerio.load(html);
  const m = $('meta[property="og:description"]').attr("content")?.match(/([\d.,]+)([KMB]?) monthly listeners/);
  const unit = { "": 1, K: 1e3, M: 1e6, B: 1e9 }[m?.[2] ?? ""]!;
  return {
    artist: $('meta[property="og:title"]').attr("content") ?? "",
    monthly: m ? Math.round(Number(m[1].replace(/,/g, "")) * unit) : null,
  };
}

/** The profile's own data is the last user object on the page. */
export function parseSoundcloud(html: string): { artist: string; followers: number | null } {
  const last = (key: string) => [...html.matchAll(new RegExp(`"${key}":("(?:[^"\\\\]|\\\\.)*"|\\d+)`, "g"))].at(-1)?.[1];
  return {
    artist: JSON.parse(last("username") ?? '""'),
    followers: count(last("followers_count") ?? ""),
  };
}

export const parseSongkickFollowers = (html: string): number | null =>
  count(html.match(/([\d,]+) fans get concert alerts/)?.[1] ?? "");

const fold = (s: string) => s.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Whether a page names the artist we asked for, so a wrong ID is never stored. Some add a note
 * after their own name, like "KETTAMA (G-TOWN FOREVER)".
 */
export const sameArtist = (page: string, artist: string): boolean =>
  fold(artist) !== "" && [page, page.replace(/\s*\([^)]*\)\s*$/, "")].some((p) => fold(p) === fold(artist));
