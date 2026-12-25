import { describe, expect, it } from "vitest";
import {
  cityStats, coArtists, collabs, festivalName, gigRows, isOnTour, releaseRows, releaseSummary,
  residencies, residencyPartners, statCards, trajectory,
} from "@/lib/stats";
import type { Gig, Release } from "@/lib/types";

const TODAY = "2026-12-25";
const ME = "Test Act";
let id = 0;

const gig = (date: string, venue: string, rest: Partial<Gig> = {}): Gig => ({
  id: String(id++), artist_id: "a", date, date_end: null, venue_name: venue, venue_city: "Leeds", venue_region: null, venue_country: "UK",
  venue_lat: 53.8, venue_lng: -1.55, event_name: null, billing_position: null, gig_type: "club", is_sold_out: false,
  notable: null, co_artists: [], lineup_position: null, lineup_size: null, source: "test", source_url: null, ...rest,
});
const release = (title: string, rest: Partial<Release> = {}): Release => ({
  id: String(id++), artist_id: "a", title, release_type: "single", release_date: null, release_year: null, label: null,
  collaborators: [], chart_positions: null, certifications: [], awards: [], is_award_nominated: null, notable: null,
  source: "test", ...rest,
});
const card = (gigs: Gig[], label: RegExp, today = TODAY) => statCards(gigs, today, ME).find((c) => label.test(c.label));

describe("stat cards", () => {
  const gigs = [
    gig("2025-05-01", "A"), gig("2026-05-01", "A"), gig("2026-06-01", "B", { venue_country: "France", venue_city: "Paris" }),
    gig("2026-12-31", "C"), gig("2027-02-01", "D"),
  ];

  it("takes the year from the date passed in and keeps announced shows out of the count", () => {
    expect(card(gigs, /^2026 gigs$/)).toMatchObject({ value: "2", sub: "played, plus 1 still to come" });
    expect(card(gigs, /^2027 gigs$/, "2027-06-01")).toMatchObject({ value: "1", sub: "across 1 country" });
    expect(card(gigs, /^Career gigs$/)).toMatchObject({ value: "3", sub: "since 2025" });
  });

  it("swaps the sold out card for venues when the source never says", () => {
    expect(card(gigs, /^Sold out$/)).toBeUndefined();
    expect(card(gigs, /^Venues played$/)).toMatchObject({ value: "2", sub: "in 2 cities" });
    expect(card([...gigs, gig("2026-07-01", "A", { is_sold_out: true })], /^Sold out$/)).toMatchObject({ value: "1", sub: "inc. A" });
  });

  it("shows the best residency with its span and top guest, else the most played venue", () => {
    const run = ["2025-07-02", "2025-07-09", "2025-09-03"].map((d, i) =>
      gig(d, "Hï Ibiza", { venue_city: "Sant Josep de sa Talaia", venue_country: "Spain", co_artists: i ? ["Guest", ME] : [ME] }));
    expect(card(run, /residency/)).toEqual({
      label: "Ibiza residency ’25", value: "3 nights", sub: "Hï Ibiza, Jul 2 – Sep 3 w/ Guest",
    });
    expect(card(gigs, /^Most played venue$/)).toMatchObject({ value: "2x", sub: "A, Leeds" });
  });

  it("returns nothing for an artist with no gigs", () => expect(statCards([], TODAY, ME)).toEqual([]));
});

describe("residencies", () => {
  it("needs three club shows at a named venue inside one year", () => {
    const at = (venue: string, dates: string[], rest?: Partial<Gig>) => dates.map((d) => gig(d, venue, rest));
    expect(residencies(at("X", ["2024-12-01", "2025-01-01", "2025-02-01"]))).toEqual([]);
    expect(residencies(at("TBA, Leeds", ["2025-01-01", "2025-02-01", "2025-03-01"]))).toEqual([]);
    expect(residencies(at("Park", ["2025-01-01", "2025-02-01", "2025-03-01"], { gig_type: "festival" }))).toEqual([]);
    expect(residencies(at("X", ["2025-01-01", "2025-02-01", "2025-03-01"]))).toMatchObject([{ venue: "X", nights: 3, year: 2025 }]);
  });
});

describe("a season's bill filed under every date", () => {
  const season = ["2019-07-21", "2019-07-28", "2019-08-11", "2019-08-18"].map((d, i) =>
    gig(d, "Track", { co_artists: i % 2 ? ["A", "B", "C"] : ["C", "A", "B"] }));
  it("is neither a residency nor repeated shared bills", () => {
    expect(residencies(season)).toEqual([]);
    expect(coArtists(season, ME).map((a) => a.shared)).toEqual([1, 1, 1]);
  });
});

describe("trajectory", () => {
  it("scores only known billings, keeps empty years and ignores the future", () => {
    const years = trajectory([
      gig("2023-01-01", "A", { billing_position: "headliner" }), gig("2023-02-01", "B", { billing_position: "support" }),
      gig("2023-03-01", "C"), gig("2025-03-01", "D"), gig("2027-03-01", "E", { billing_position: "headliner" }),
    ], TODAY);
    expect(years.map((y) => [y.year, y.gigs, y.known, y.billing])).toEqual([
      [2023, 3, 2, 50], [2024, 0, 0, null], [2025, 1, 0, null], [2026, 0, 0, null],
    ]);
  });
});

describe("cities and rows", () => {
  it("merges districts but not same-named cities in different countries", () => {
    const { rows, places } = gigRows([
      gig("2025-01-01", "A", { venue_city: "Brooklyn", venue_country: "US" }),
      gig("2025-01-02", "B", { venue_city: "New York", venue_country: "US" }),
      gig("2025-01-03", "C", { venue_city: "Birmingham", venue_country: "US" }),
      gig("2025-01-04", "D", { venue_city: "Birmingham", venue_country: "UK" }),
    ], ME);
    expect(cityStats(rows, places).map((c) => `${c.city} ${c.country} ${c.count}`))
      .toEqual(["New York US 2", "Birmingham UK 1", "Birmingham US 1"]);
  });

  it("keeps cities that share a name in different states apart", () => {
    const { places } = gigRows([
      gig("2025-01-01", "A", { venue_city: "Portland", venue_region: "OR", venue_country: "US", venue_lat: 45.52, venue_lng: -122.67 }),
      gig("2025-01-02", "B", { venue_city: "Portland", venue_region: "ME", venue_country: "US", venue_lat: 43.66, venue_lng: -70.26 }),
    ], ME);
    expect(places.map((p) => p.lat)).toEqual([43.66, 45.52]);
  });

  it("copes with TBA venues, no city and no coordinates", () => {
    const { rows, places } = gigRows([
      gig("2025-01-01", "TBA", { venue_city: null, venue_lat: null, venue_lng: null }),
      gig("2025-01-02", "TBA, Leeds", { venue_lat: null, venue_lng: null }),
      gig("2025-01-03", "A"),
    ], ME);
    expect(rows.map((r) => [r.title, r.place])).toEqual([["A", 0], ["Venue TBA", 0], ["Venue TBA", undefined]]);
    expect(places).toEqual([{ city: "Leeds", country: "UK", lat: 53.8, lng: -1.55 }]);
  });

  it("leads with the festival name and trims long lineups", () => {
    const [row] = gigRows([gig("2025-01-01", "Big Park", {
      gig_type: "festival", event_name: "Fest (Day Pass) with Test Act 2025", co_artists: ["a", "b", ME, "c", "d", "e"],
    })], ME).rows;
    expect(row).toMatchObject({ title: "Fest", sub: "Big Park", with: ["a", "b", "c"], more: 2 });
    expect(festivalName("2025")).toBe("2025");
  });
});

describe("network", () => {
  const crowd = Array.from({ length: 60 }, (_, i) => `Act ${i}`);
  const gigs = [
    gig("2024-01-01", "Room", { co_artists: ["Friend", ME] }), gig("2024-02-01", "Room", { co_artists: ["friend"] }),
    gig("2025-01-01", "Field", { co_artists: [...crowd, "Friend"], gig_type: "festival", event_name: "Mega 2025" }),
  ];

  it("ranks by small bills, counts big ones apart and leaves the artist out", () => {
    const list = coArtists(gigs, ME, new Map([["friend", "friend-slug"]]));
    expect(list[0]).toEqual({ name: "Friend", shared: 2, big: 1, context: "2x at Room", slug: "friend-slug" });
    expect(list[1]).toMatchObject({ shared: 0, big: 1, context: "Mega, Jan 2025" });
    expect(list.some((a) => a.name === ME)).toBe(false);
  });

  it("finds release collabs and named B2B sets", () => {
    const found = collabs(
      [gig("2024-05-01", "Room", { event_name: "Test Act B2B Friend" }), gig("2024-06-01", "Room", { co_artists: ["X b2b Y"] })],
      [release("One", { release_year: 2020, collaborators: ["Singer", ME] }), release("Two", { release_year: 2022, collaborators: ["Singer"] })],
      ME, new Map(),
    );
    expect(found).toEqual([
      { who: "Singer", what: "“One”, “Two”", when: "2020–2022", slug: null },
      { who: "Friend", what: "B2B at Room", when: "2024", slug: null },
    ]);
  });

  it("lists who played alongside during a residency, but not the venue itself", () => {
    const run = [2019, 2020, 2023].flatMap((y) =>
      ["01-01", "01-08", "01-15"].map((d) => gig(`${y}-${d}`, "Room", { co_artists: ["Friend", "Room"] })));
    expect(residencyPartners([...run, ...gigs], ME, new Map())).toEqual([{
      venue: "Room", city: "Leeds", nights: 9, years: "2019–2020, 2023", partners: [{ name: "Friend", shared: 9, slug: null }],
    }]);
  });
});

describe("releases", () => {
  const list = [
    release("Old", { release_date: "2018-03-01", label: "L1" }),
    release("Hit", { release_year: 2023, chart_positions: { UK: 14, AUS: 1 }, awards: ["Won"], collaborators: [ME, "Singer"] }),
    release("Undated"),
  ];
  it("sorts newest first with undated last, best charts first", () => {
    const rows = releaseRows(list, ME);
    expect(rows.map((r) => [r.title, r.year])).toEqual([["Hit", 2023], ["Old", 2018], ["Undated", null]]);
    expect(rows[0]).toMatchObject({ with: ["Singer"], notes: ["AUS #1", "UK #14"], awards: ["Won"] });
  });
  it("summarises", () => {
    expect(releaseSummary(list, { label: "L1", labels: ["L2"] }))
      .toEqual({ total: 3, numberOnes: 1, awards: 1, labels: ["L1", "L2"] });
  });
});

it("is on tour with a recent or upcoming show only", () => {
  expect(isOnTour([gig("2026-11-01", "A")], TODAY)).toBe(true);
  expect(isOnTour([gig("2027-05-01", "A")], TODAY)).toBe(true);
  expect(isOnTour([gig("2026-06-01", "A")], TODAY)).toBe(false);
});
