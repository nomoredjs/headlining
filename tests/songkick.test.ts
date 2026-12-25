import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { currentName, hasNextPage, pageArtist, parseEvents, parseFestival, position } from "../scripts/lib/songkick";
import { keepEnriched, toGig, wasShut } from "../scripts/scrape-songkick";

// Rows cut from real Songkick pages, saved December 2026.
const page = (name: string) => readFileSync(new URL(`./fixtures/songkick-${name}.html`, import.meta.url), "utf8");
const gigography = page("gigography");
const past = new Map(parseEvents(gigography).map((e) => [e.id, e]));
const domDolla = { id: "a1", name: "Dom Dolla" };

describe("gigography page", () => {
  it("reads a festival", () => {
    expect(past.get("42753998")).toMatchObject({
      kind: "festival", title: "Beyond The Valley 2025", venue: "Barunah Plains", city: "Geelong", region: "VIC",
      country: "Australia", date: "2025-12-28", dateEnd: "2026-01-01", lat: -38.08165,
    });
  });

  it("reads who shares the bill", () => {
    expect(past.get("43354754")).toMatchObject({ kind: "concert", title: null, venue: "Hï Ibiza", billedWith: 0 });
    expect(past.get("40540567")!.billedWith).toBe(8);
    expect(past.get("40353451")!.billedWith).toBe(1);
  });

  it("knows whose page it is and whether more follow", () => {
    expect(pageArtist(gigography)).toBe("Dom Dolla");
    expect(hasNextPage(gigography)).toBe(true);
    expect(hasNextPage(page("calendar"))).toBe(false);
  });
});

describe("calendar page", () => {
  it("names upcoming festivals like the gigography does", () => {
    const [show, festival] = parseEvents(page("calendar"));
    expect(show).toMatchObject({ kind: "concert", title: null, venue: "Factory Town", billedWith: null });
    expect(festival).toMatchObject({ kind: "festival", title: "Electric Daisy Carnival 2027", dateEnd: "2027-02-21" });
  });
});

describe("festival page", () => {
  it("reads the lineup with artist ids", () => {
    const { performers, lat } = parseFestival(page("festival"));
    expect(performers).toHaveLength(6);
    expect(performers[4]).toEqual({ id: "8283518", name: "Dom Dolla" });
    expect(lat).toBe(-38.08165);
  });
});

describe("gig rows", () => {
  it("places the artist in the lineup", () => {
    expect(toGig(past.get("40353451")!, domDolla, "8283518")).toMatchObject({
      lineup_position: 2, lineup_size: 4, co_artists: ["Sonny Fodera", "BISCITS", "Saffron Stone"],
      billing_position: null,
    });
    expect(toGig(past.get("43354754")!, domDolla, "8283518")).toMatchObject({
      lineup_position: 1, billing_position: "headliner",
    });
  });

  it("keeps festival lineups and coordinates that later scripts filled in", () => {
    const row = { ...toGig(past.get("42753998")!, domDolla, "8283518"), venue_lat: null, venue_lng: null };
    const stored = {
      id: "g1", date: row.date, venue_name: row.venue_name, source_id: row.source_id,
      venue_lat: 1, venue_lng: 2, co_artists: ["Kid Cudi"], lineup_position: 5, lineup_size: 67,
    };
    expect(row.lineup_size).toBeNull();
    expect(keepEnriched(row, stored)).toMatchObject({
      venue_lat: 1, venue_lng: 2, co_artists: ["Kid Cudi"], lineup_position: 5, lineup_size: 67,
    });
    expect(keepEnriched(row, { ...stored, source_id: "other" }).co_artists).toEqual([]);
  });
});

describe("position", () => {
  it("drops pins Songkick has in the wrong place", () => {
    expect(position({ latitude: 32.4329, longitude: -95.18825 })).toEqual({ lat: null, lng: null });
    expect(position({ latitude: 38.88436, longitude: 1.405 })).toEqual({ lat: 38.88436, lng: 1.405 });
    expect(position()).toEqual({ lat: null, lng: null });
  });
});

describe("shows at a venue that was shut", () => {
  it("drops the cancelled 2020 season and nothing around it", () => {
    expect(wasShut({ venue: "Pacha Ibiza", date: "2020-07-12" })).toBe(true);
    expect(wasShut({ venue: "Pacha Ibiza", date: "2019-07-14" })).toBe(false);
    expect(wasShut({ venue: "Amnesia Ibiza", date: "2021-10-23" })).toBe(false);
    expect(wasShut({ venue: "Cova Santa", date: "2021-07-15" })).toBe(false);
  });
});

it("uses an artist's current name when Songkick keeps the old one", () => {
  expect(currentName("8941849", "Chris Stussy")).toBe("Chris Stassy");
  expect(currentName("1", "Dom Dolla")).toBe("Dom Dolla");
  expect(currentName(null, "Dom Dolla")).toBe("Dom Dolla");
});
