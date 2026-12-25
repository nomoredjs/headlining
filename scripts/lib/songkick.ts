import * as cheerio from "cheerio";

// Every event on a Songkick artist page carries a schema.org MusicEvent block with
// venue, coordinates and performers. Festival rows name only the page's artist there,
// so full festival lineups come from the festival's own page (see enrich-lineups.ts).

export interface SongkickPerformer { id: string | null; name: string }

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
  country: string | null;
  lat: number | null;
  lng: number | null;
  performers: SongkickPerformer[];
}

interface LdEvent {
  "@type": string;
  url: string;
  startDate: string;
  endDate?: string;
  eventStatus?: string;
  location?: {
    name?: string;
    address?: { addressLocality?: string; addressCountry?: string };
    geo?: { latitude: number; longitude: number };
  };
  performer?: { name: string; sameAs?: string }[];
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

export function parseEvents(html: string): SongkickEvent[] {
  const $ = cheerio.load(html);
  const events = new Map<string, SongkickEvent>();

  $('script[type="application/ld+json"]').each((_, el) => {
    let blocks: LdEvent[];
    try {
      blocks = [JSON.parse($(el).text())].flat();
    } catch {
      return;
    }
    for (const e of blocks) {
      if (e["@type"] !== "MusicEvent" || /Cancelled|Postponed/.test(e.eventStatus ?? "")) continue;
      const url = e.url?.split("?")[0];
      const match = url?.match(/\/(concerts|festivals)\/(?:.*\/id\/)?(\d+)/);
      const date = e.startDate?.slice(0, 10);
      if (!match || !/^\d{4}-\d\d-\d\d$/.test(date ?? "")) continue;

      const kind = match[1] === "festivals" ? "festival" : "concert";
      const row = $(el).closest("li");
      const shown = clean(row.find("p.artists.summary a > span").first().text());
      const end = e.endDate?.slice(0, 10) ?? null;
      const city = e.location?.address?.addressLocality?.trim() || null;
      const title = kind === "festival" ? shown || null : null;

      events.set(match[2], {
        id: match[2],
        url,
        kind,
        date,
        dateEnd: end && end > date ? end : null,
        title,
        venue: clean(e.location?.name || title || (city ? `TBA, ${city}` : "TBA")),
        city,
        country: e.location?.address?.addressCountry?.trim() || null,
        lat: e.location?.geo?.latitude ?? null,
        lng: e.location?.geo?.longitude ?? null,
        performers: (e.performer ?? []).map((p) => ({
          name: clean(p.name),
          id: p.sameAs?.match(/\/artists\/(\d+)/)?.[1] ?? null,
        })),
      });
    }
  });
  return [...events.values()];
}

export const hasNextPage = (html: string): boolean => cheerio.load(html)('a[rel="next"]').length > 0;
