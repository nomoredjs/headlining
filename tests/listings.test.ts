import { describe, expect, it } from "vitest";
import seedArtists from "../data/seed/artists.json";
import { isKnown, planSync, sameVenue } from "../scripts/lib/listings";
import { actsIn, parseListings, plays } from "../scripts/lib/nineteen-hz";
import { entries, residencyNights, venues, weeklyDates } from "../scripts/lib/residencies";

const place = (date: string, venue_name: string, venue_city = "Miami", extra = {}) =>
  ({ id: `${date}${venue_name}`, date, date_end: null, venue_name, venue_city, gig_type: "club" as const, ...extra });

describe("residency list", () => {
  it("covers every week between the two ends", () => {
    expect(weeklyDates(["2026-06-01", "2026-07-27"])).toHaveLength(9);
    expect(() => weeklyDates(["2026-06-01", "2026-07-28"])).toThrow();
  });

  // The clubs' own counts for these runs.
  it("matches the number of nights the clubs announced", () => {
    const count = (slug: string, year: string) =>
      residencyNights(slug, "x").filter((g) => g.date.startsWith(year) && g.billing_position === "headliner").length;
    expect(count("fisher", "2025")).toBe(17);
    expect(count("fisher", "2026")).toBe(15);
    expect(count("dom-dolla", "2026")).toBe(13);
    expect(count("john-summit", "2026")).toBe(9);
    expect(count("jamie-jones", "2025")).toBe(16);
    expect(count("adam-beyer", "2026")).toBe(9);
  });

  it("only holds known artists and venues, each with a source and valid dates", () => {
    const slugs = new Set(seedArtists.map((a) => a.slug));
    for (const e of entries) {
      expect(slugs, e.artist).toContain(e.artist);
      expect(venues, e.venue).toHaveProperty(e.venue);
      expect(e.source_url).toMatch(/^https:\/\//);
      expect(residencyNights(e.artist, "x").length).toBeGreaterThan(0);
    }
    for (const slug of slugs) {
      const keys = residencyNights(slug, "x").map((g) => `${g.date}|${g.venue_name}`);
      expect(new Set(keys).size, slug).toBe(keys.length);
    }
  });
});

describe("telling shows apart", () => {
  it("sees one venue under two names", () => {
    expect(sameVenue("Shed A At Pier 48", "Pier 48")).toBe(true);
    expect(sameVenue("M2", "M2 Miami", "Miami")).toBe(true);
    expect(sameVenue("Club Space", "The Club", "Miami")).toBe(false);
    expect(sameVenue("Miami Beach Club", "Factory Town Miami", "Miami")).toBe(false);
  });

  it("keeps two shows on one day at different venues", () => {
    const known = [place("2026-12-31", "Factory Town")];
    expect(isKnown(place("2026-12-31", "Palm Tree Club"), known)).toBe(false);
    expect(isKnown(place("2026-12-31", "Factory Town Hialeah"), known)).toBe(true);
    expect(isKnown(place("2027-01-01", "Factory Town"), known)).toBe(false);
  });

  it("sees one venue filed under neighbouring cities", () => {
    expect(isKnown(place("2027-02-06", "Cow Palace", "San Francisco"), [place("2027-02-06", "Cow Palace", "Daly City")])).toBe(true);
  });

  it("matches any day of a festival already on record", () => {
    const known = [place("2027-03-05", "M3F", "Phoenix", { date_end: "2027-03-06", gig_type: "festival" })];
    expect(isKnown(place("2027-03-06", "Steele Park", "Phoenix", { gig_type: "festival" }), known)).toBe(true);
  });

  it("drops a stored show once another source has it, or once it may go", () => {
    const stored = [place("2026-12-31", "Factory Town"), place("2027-02-01", "Sable"), place("2026-01-01", "Old Club")];
    const { add, drop } = planSync([place("2026-12-31", "Factory Town")], [place("2026-12-31", "Factory Town")], stored,
      (g) => g.date > "2026-12-25");
    expect(add).toEqual([]);
    expect(drop.map((g) => g.venue_name)).toEqual(["Factory Town", "Sable"]);
  });
});

describe("19hz", () => {
  // Shapes copied from the real calendar, December 2026.
  const row = (event: string, date: string) =>
    `<tr><td>Thu</td><td>${event}<td>house</td><td>21+</td><td></td><td></td><td><div class='shrink'>${date}</div></td></tr>`;
  const html = `<table>${row("<a href='x'>Dom Dolla, SG Lewis, FCUKERS DJs</a> @ Factory Town (Miami)", "2026/12/31")}
    ${row("<a href='x'>Day One 2027 (#1114552|Azzecca#), (#1110930|Patrick Topping#)</a> @ Prysm (Chicago)", "2027/01/01")}
    ${row("<a href='x'>Jashan 2027 w/ DJ Alfaa</a> @ 655 Dixon Rd (Toronto)", "2026/12/31")}
    ${row("<a href='x'>Fisher (Nyw)</a> @ WaMu Theater (Seattle, WA)", "2027/01/01")}
    ${row("<a href='x'>Deep Listening: Bonobo - Black Sands</a> @ Shibuya Hi-Fi (Seattle, WA)", "2027/01/21")}
    <tr class='even'><td>Mondays</td><td>Synth Battle @ Gramps (Miami)</td><td></td></tr></table>`;
  const [dolla, dayOne, jashan, fisher, playback, ...rest] = parseListings(html);

  it("reads dated events and skips the weekly ones", () => {
    expect(rest).toEqual([]);
    expect(dolla).toMatchObject({ date: "2026-12-31", venue: "Factory Town", city: "Miami", state: null });
    expect(fisher).toMatchObject({ venue: "WaMu Theater", city: "Seattle", state: "WA" });
  });

  it("finds artists who play, not streets or album nights", () => {
    expect(plays(dolla, "Dom Dolla")).toBe(true);
    expect(plays(dayOne, "Patrick Topping")).toBe(true);
    expect(plays(fisher, "Fisher")).toBe(true);
    expect(plays(jashan, "Dixon")).toBe(false);
    expect(plays(playback, "Bonobo")).toBe(false);
  });

  it("splits a title into names", () => {
    expect(actsIn("Drumcode DC: Adam Beyer, Genesi b2b Charles D")).toEqual(["Drumcode DC", "Adam Beyer", "Genesi", "Charles D"]);
    expect(actsIn("Mau P Presents: Generation Rebrand")).toContain("Mau P");
  });
});
