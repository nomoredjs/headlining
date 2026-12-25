import { describe, expect, it } from "vitest";
import { companyOf, findTies, labelKey, sceneAuthority, type AuthorityArtist } from "@/lib/authority";
import type { ScoreGig } from "@/lib/axis-scores";

const today = "2026-12-25";
const gig = (date: string, co_artists: string[] = []): ScoreGig => ({
  date, gig_type: "club", venue_name: "Room", venue_city: null, venue_country: "UK", event_name: null,
  lineup_position: null, lineup_size: null, co_artists,
});
const nights = (from: number, co: string[]) => Array.from({ length: 40 }, (_, i) => gig(`${from + (i % (2027 - from))}-05-01`, co));
const artist = (slug: string, from: number, co: string[], more: Partial<AuthorityArtist> = {}): AuthorityArtist => ({
  slug, artist: { name: slug, label: null, labels: [], b2bs: [] }, gigs: nights(from, co), releases: [],
  ownsLabel: false, reference: more.hand !== undefined, ...more,
});
const legends = ["l1", "l2", "l3"].map((s, i) => artist(s, 2008, ["l1", "l2", "l3"], { hand: 94 + i }));
const mainstage = ["m1", "m2", "m3"].map((s, i) => artist(s, 2020, ["m1", "m2", "m3"], { hand: 62 + i }));
const score = (...extra: AuthorityArtist[]) =>
  sceneAuthority([...legends, ...mainstage, ...extra], new Set(), { today, venueScore: () => 70 });

describe("sceneAuthority", () => {
  it("follows the company an artist keeps", () => {
    const s = score(artist("under", 2015, ["l1", "l2"]), artist("main", 2015, ["m1", "m2"]));
    expect(s.get("under")).toBeGreaterThan(s.get("main")!);
  });
  it("rewards years on the road", () => {
    const s = score(artist("old", 2010, ["l1", "m1"]), artist("new", 2024, ["l1", "m1"]));
    expect(s.get("old")).toBeGreaterThan(s.get("new")!);
  });
  it("rewards playing back to back with respected artists", () => {
    const withPartner = (slug: string, partner: string) => artist(slug, 2015, ["l1", "m1"], {
      artist: { name: slug, label: null, labels: [], b2bs: [{ name: partner, sets: [{ event: null, year: 2026, url: null }] }] },
    });
    const s = score(withPartner("up", "l3"), withPartner("down", "m1"));
    expect(s.get("up")).toBeGreaterThan(s.get("down")!);
  });
  it("gives a hand score half the say", () => {
    const [low, high] = [50, 90].map((hand) => score(artist("x", 2015, ["l1", "m1"], { hand, reference: false })).get("x")!);
    expect(high - low).toBeGreaterThan(15);
    expect(high - low).toBeLessThan(30);
  });
  it("keeps the hand score when there are too few shows, and says nothing without one", () => {
    const few = { gigs: [gig("2024-01-01")] };
    const s = score(artist("known", 2024, [], { ...few, hand: 80, reference: false }), artist("unknown", 2024, [], few));
    expect(s.get("known")).toBe(80);
    expect(s.has("unknown")).toBe(false);
  });
});

describe("ties", () => {
  it("go both ways and leave out shows that haven't happened", () => {
    const ties = findTies([artist("a", 2024, [], { gigs: [gig("2026-01-01", ["b"]), gig("2027-01-01", ["c"])] }), artist("b", 2024, []), artist("c", 2024, [])], today);
    expect(ties.get("b")!.get("a")).toBeGreaterThan(0);
    expect(ties.get("c")!.size).toBe(0);
  });
  it("count most where two artists meet more often than chance", () => {
    const ties = new Map([["x", new Map([["busy", 2], ["friend", 2]])], ["busy", new Map([["x", 2], ["y", 60]])],
      ["friend", new Map([["x", 2]])], ["y", new Map([["busy", 60]])]]);
    expect(companyOf("x", ties, new Map([["busy", 60], ["friend", 90]]), 75)).toBeGreaterThan(80);
  });
});

it("reads one label from its different spellings", () => {
  expect(labelKey("Drumcode Records")).toBe(labelKey("Drumcode"));
  expect(labelKey("Music")).toBe("music");
});
