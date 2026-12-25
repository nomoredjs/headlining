import * as cheerio from "cheerio";
import misplaced from "../../data/seed/songkick-misplaced.json";
import renames from "../../data/seed/songkick-renames.json";

// Every event on a Songkick artist page carries a schema.org MusicEvent block with
// venue, coordinates and performers. Festival rows name only the page's artist there,
// so full festival lineups come from the festival's own page (see enrich-lineups.ts).

export interface SongkickPerformer { id: string | null; name: string }

/** Some artists change their name and Songkick keeps the old one. Keyed by Songkick ID. */
export const currentName = (id: string | null, name: string): string =>
  (id && (renames as Record<string, string>)[id]) || name;

export interface SongkickEvent {
  id: string;
  url: string;
  kind: "concert" | "festival";
  date: string;
  dateEnd: string | null;
  /** Festival name as shown on the page. Concerts have no name of their own. */
  title: string | null;
  venue: string;
  city: string | null;
  region: string | null;
  country: string | null;
  lat: number | null;
  lng: number | null;
  performers: SongkickPerformer[];
  /** How many other acts the listing names as sharing the bill. Support acts are left out. */
  billedWith: number | null;
}

interface LdEvent {
  "@type": string;
  url: string;
  startDate: string;
  endDate?: string;
  eventStatus?: string;
  location?: {
    name?: string;
    address?: { addressLocality?: string; addressRegion?: string; addressCountry?: string };
    geo?: { latitude: number; longitude: number };
  };
  performer?: { name: string; sameAs?: string }[];
}

// Some festival names arrive double-escaped ("Up &amp; Up").
const clean = (s: string) => s.replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

type Row = ReturnType<cheerio.CheerioAPI>;

const WRONG_PINS = new Set(Object.values(misplaced).map(String));

/** Leaves out pins known to be in the wrong place. backfill-geocode.ts then finds a better one. */
export function position(geo?: { latitude?: number; longitude?: number }): { lat: number | null; lng: number | null } {
  const { latitude: lat = null, longitude: lng = null } = geo ?? {};
  return lat == null || lng == null || WRONG_PINS.has(`${lat},${lng}`) ? { lat: null, lng: null } : { lat, lng };
}

const ldEvents = ($: cheerio.CheerioAPI, el: Row[0]): LdEvent[] => {
  try {
    return [JSON.parse($(el).text())].flat().filter((e) => e?.["@type"] === "MusicEvent");
  } catch {
    return [];
  }
};

const idFrom = (link?: string): string | null => link?.match(/\/artists\/(\d+)/)?.[1] ?? null;

/** Reads "Dom Dolla with Tinlicker, Artbat, and 6 others". Calendar pages don't have it. */
function billedWith(row: Row): number | null {
  const summary = row.find("p.artists.summary a > span").first();
  if (!summary.length) return null;
  const others = clean(summary.text().replace(summary.find("strong").first().text(), "")).replace(/^with /, "");
  if (!others) return 0;
  const more = Number(others.match(/ (\d+) others?$/)?.[1] ?? 0);
  return others.replace(/,? and \d+ others?$/, "").split(/, and |, | and /).length + more;
}

/** Gigography and calendar pages name festivals in different places. */
function festivalTitle(row: Row): string | null {
  const title = clean(
    row.find("p.artists.summary a > span").first().text() ||
    row.find("img.event-image").attr("alt") ||
    row.find(".event-details.festival .secondary-detail").text());
  return title.replace(/\b(\d{4}) \1$/, "$1") || null;
}

export function parseEvents(html: string): SongkickEvent[] {
  const $ = cheerio.load(html);
  const events = new Map<string, SongkickEvent>();

  $('script[type="application/ld+json"]').each((_, el) => {
    for (const e of ldEvents($, el)) {
      if (/Cancelled|Postponed/.test(e.eventStatus ?? "")) continue;
      const url = e.url?.split("?")[0];
      const match = url?.match(/\/(concerts|festivals)\/(?:.*\/id\/)?(\d+)/);
      const date = e.startDate?.slice(0, 10);
      if (!match || !/^\d{4}-\d\d-\d\d$/.test(date ?? "")) continue;

      const kind = match[1] === "festivals" ? "festival" : "concert";
      const title = kind === "festival" ? festivalTitle($(el).closest("li")) : null;
      if (/^(postponed|cancell?ed)\b/i.test(title ?? "")) continue;
      const end = e.endDate?.slice(0, 10) ?? null;
      const city = e.location?.address?.addressLocality?.trim() || null;

      events.set(match[2], {
        id: match[2],
        url,
        kind,
        date,
        dateEnd: end && end > date ? end : null,
        title,
        venue: clean(e.location?.name || title || (city ? `TBA, ${city}` : "TBA")),
        city,
        region: e.location?.address?.addressRegion?.trim() || null,
        country: e.location?.address?.addressCountry?.trim() || null,
        ...position(e.location?.geo),
        performers: (e.performer ?? []).map((p) => performer(p.name, idFrom(p.sameAs))),
        billedWith: kind === "concert" ? billedWith($(el).closest("li")) : null,
      });
    }
  });
  return [...events.values()];
}

const performer = (name: string, id: string | null): SongkickPerformer => ({ id, name: currentName(id, clean(name)) });

export const hasNextPage = (html: string): boolean => cheerio.load(html)('a[rel="next"]').length > 0;

/** Whose page this is, so an ID that belongs to someone else is caught. */
export const pageArtist = (html: string): string | null =>
  cheerio.load(html)("title").text().match(/^\s*(.+?) Gigography\b/)?.[1] ?? null;

export interface FestivalPage { performers: SongkickPerformer[]; lat: number | null; lng: number | null }

/** Full lineup from a festival's own page, in page order. */
export function parseFestival(html: string): FestivalPage {
  const $ = cheerio.load(html);
  const event = $('script[type="application/ld+json"]').toArray().flatMap((el) => ldEvents($, el))[0];
  const listed = $("#lineup a.artist-profile").toArray().map((el) =>
    performer($(el).find(".artist-name").text(), idFrom($(el).attr("href"))));
  const structured = (event?.performer ?? []).map((p) => performer(p.name, idFrom(p.sameAs)));
  return {
    performers: (listed.length >= structured.length ? listed : structured).filter((p) => p.name),
    ...position(event?.location?.geo),
  };
}
