import { describe, expect, it } from "vitest";
import festivals from "../data/seed/festival-credibility.json";
import venues from "../data/seed/venue-credibility.json";
import {
  billmates, calibrateAxes, collectSignals, idleness, MEASURED, nextTrajectory, referenceLookup, scoreAxes, streamingScore,
  type ArtistSignals, type AxisScores, type ScoreGig, type ScoringContext,
} from "@/lib/axis-scores";
import { continentOf, continentOfOrigin } from "@/lib/geo";

type Entry = { name: string; aliases?: string[]; score: number; city?: string };
const expand = (list: Entry[]) => list.flatMap((e) => [e.name, ...(e.aliases ?? [])].map((name) => ({ ...e, name })));
const venue = referenceLookup(expand(venues));
const festival = referenceLookup(expand(festivals));

describe("reference lookup", () => {
  it("matches names as Songkick prints them", () => {
    expect(venue("Hï Ibiza", "Sant Josep de sa Talaia")).toBe(90);
    expect(venue("Fabric", "London")).toBe(96);
    expect(venue("DC-10", "Ibiza")).toBe(95);
    expect(festival("Electric Daisy Carnival 2026")).toBe(85);
    expect(festival("Ultra Music Festival Miami 2025")).toBe(88);
    expect(festival("Coachella Valley Music and Arts Festival - Weekend 1 - 2022")).toBe(92);
  });
  it("needs whole words and the right city", () => {
    expect(venue("Amnesia Milano", "Milan")).toBeNull();
    expect(venue("Fabrica", "London")).toBeNull();
    expect(festival("Trade Festival 2024")).toBeNull();
  });
});

describe("geo", () => {
  it("reads Songkick countries and origins", () => {
    expect(continentOf("US")).toBe("North America");
    expect(continentOf("UK")).toBe("Europe");
    expect(continentOf("Korea, Republic Of")).toBe("Asia");
    expect(continentOf("Nowhere")).toBeNull();
    expect(continentOfOrigin("Melbourne, Australia")).toBe("Oceania");
    expect(continentOfOrigin("Chile/Germany")).toBe("Europe");
  });
});

const today = "2026-12-25";
const ctx: ScoringContext = {
  today, venueScore: venue, festivalScore: festival, tracked: new Set(["me", "tracked", "another"]),
};
const artist = {
  name: "Me", origin: "UK", songkick_followers: 50_000, soundcloud_followers: 200_000,
  spotify_monthly_listeners: 2_000_000, total_streams: null, instagram_followers: 500_000, b2bs: [],
};
const gig = (g: Partial<ScoreGig>): ScoreGig => ({
  date: "2026-06-01", venue_name: "Fabric", venue_city: "London", venue_country: "UK", event_name: null,
  gig_type: "club", lineup_position: null, lineup_size: null, co_artists: [], ...g,
});
const times = (n: number, g: Partial<ScoreGig>) => Array.from({ length: n }, (_, i) =>
  gig({ ...g, venue_name: g.venue_name ?? `Room ${i}` }));
const signals = (gigs: ScoreGig[]) => collectSignals(artist, gigs, [], ctx).axes;

describe("billmates", () => {
  it("counts both halves of a b2b, once, and not the artist", () => {
    expect(billmates({ co_artists: ["Me b2b Other", "OTHER", "Third"] }, "me")).toEqual(["other", "third"]);
  });
});

describe("collectSignals", () => {
  it("says nothing without enough shows, and ignores the future", () => {
    expect(signals(times(9, {})).club).toBeNull();
    expect(signals([...times(9, {}), ...times(5, { date: "2027-01-01" })]).club).toBeNull();
    expect(signals(times(10, {})).club).not.toBeNull();
  });
  it("counts a recent festival for more than an old one", () => {
    const at = (date: string) => signals(times(20, { gig_type: "festival", date })).festival!.appearances!;
    expect(at("2026-06-01")).toBeGreaterThan(at("2020-06-01"));
  });
  it("counts every night of a season in a good room as residency, and three rooms as none", () => {
    const nights = (n: number, venue_name?: string) =>
      signals([...times(10, { venue_name: undefined }), ...times(n, venue_name ? { venue_name, venue_city: "Ibiza" } : {})]).club!.residencies!;
    expect(nights(10, "Hï Ibiza")).toBeGreaterThan(nights(3, "Hï Ibiza"));
    expect(nights(3, "Hï Ibiza")).toBeGreaterThan(0);
    expect(nights(3)).toBe(0);
  });
  it("doesn't mark down a room nobody has rated", () => {
    const good = times(10, { venue_name: "Fabric" });
    expect(signals([...good, ...times(30, {})]).club!.rooms).toBe(signals(good).club!.rooms);
  });
  it("gives a shared club night more weight than a crowded festival", () => {
    const crowd = Array.from({ length: 200 }, (_, i) => `Act ${i}`);
    const met = (co_artists: string[]) => signals(times(10, { date: "2020-01-01", co_artists })).connectivity!.tracked!;
    expect(met(["Tracked"])).toBeGreaterThan(met(["Tracked", ...crowd]));
  });
});

// A made-up field of artists, from quiet to busy, with hand scores to match.
const field = Array.from({ length: 12 }, (_, n) => {
  const axes = Object.fromEntries(MEASURED.map((axis) => [axis, null])) as ArtistSignals["axes"];
  const all = collectSignals({ ...artist, songkick_followers: 1000 * 2 ** n, soundcloud_followers: 2000 * 2 ** n }, [
    ...times(20 + 8 * n, { date: "2026-01-01", co_artists: ["Tracked", `Act ${n}`] }),
    ...times(3 + n, { venue_name: "Hï Ibiza", venue_city: "Ibiza", venue_country: "Spain" }),
    ...Array.from({ length: 5 + 2 * n }, (_, i) => gig({
      gig_type: "festival", venue_country: ["Brazil", "Japan", "US", "France"][i % 4], lineup_size: 40, lineup_position: 30 - 2 * n })),
  ], Array.from({ length: 5 + n }, (_, i) => ({
    release_type: i % 2 ? "album" : "single", release_year: 2025, label: "L", collaborators: [`C${i}`],
    chart_positions: {}, awards: [], certifications: [],
  })), ctx);
  const hand = Object.fromEntries(["festival", "club", "social", "streaming", "releases", "geographic", "connectivity",
    "scene_authority"].map((axis) => [axis, 65 + 2 * n])) as AxisScores;
  return { signals: { ...all, axes: { ...axes, ...all.axes } }, hand };
});
const scales = calibrateAxes(field);
const score = (s: ArtistSignals, hand: Partial<AxisScores> = {}, typical: Partial<AxisScores> = {}) => scoreAxes(s, scales, hand, typical);

describe("scoreAxes", () => {
  it("ranks a busier artist higher on every measured axis, on the scale of the hand scores", () => {
    const [low, high] = [field[1], field[10]].map((f) => score({ ...f.signals, shows: 200 }).scores);
    for (const axis of MEASURED) {
      expect(high[axis], axis).toBeGreaterThan(low[axis]!);
      expect(low[axis]).toBeGreaterThan(50);
      expect(high[axis]).toBeLessThanOrEqual(100);
    }
  });
  it("treats everyone alike: a hand score doesn't move an axis with full data", () => {
    const s = { ...field[5].signals, shows: 200 };
    expect(score(s, { club: 99, festival: 40 }).scores).toEqual(score(s).scores);
  });
  it("leans on the hand score when most shows are missing from the source", () => {
    const s = field[5].signals;
    const own = score({ ...s, shows: 100 }, { club: 99 }).scores.club!;
    const thin = score({ ...s, shows: 30 }, { club: 99 }).scores.club!;
    expect(thin).toBeGreaterThan(own);
    expect(thin).toBeLessThan(99);
  });
  it("falls back to the hand score, then a typical one, and says so", () => {
    const empty: ArtistSignals = { ...field[5].signals, spotify: null, axes: { ...field[5].signals.axes, releases: null } };
    const { scores, sources } = score(empty, { streaming: 35 }, { streaming: 72, releases: 75 });
    expect(scores).toMatchObject({ streaming: 35, releases: 75 });
    expect(sources).toMatchObject({ streaming: "seed", releases: "typical", club: "computed" });
    expect(score(empty).scores.releases).toBeUndefined();
  });
  it("follows the documented listener benchmarks", () => {
    expect(streamingScore(9_000_000, null)).toBeGreaterThan(90);
    expect(Math.abs(streamingScore(5_600_000, null) - 85)).toBeLessThan(2);
    expect(Math.abs(streamingScore(2_000_000, null) - 72)).toBeLessThan(2);
    expect(Math.abs(streamingScore(400_000, null) - 52)).toBeLessThan(2);
  });
});

describe("inactive artists", () => {
  const on = (...dates: string[]) => dates.map((date) => ({ date }));
  it("are those with no show for 12 months and none coming up", () => {
    expect(idleness(on("2026-01-10"), "2026-12-25")).toBe(0);
    expect(idleness(on("2020-01-01", "2027-03-01"), "2026-12-25")).toBe(0);
    expect(idleness([], "2026-12-25")).toBe(0);
    expect(idleness(on("2025-12-25"), "2026-12-25")).toBeCloseTo(0.5, 2);
    expect(idleness(on("2020-01-01", "2024-09-20"), "2026-12-25")).toBe(1);
  });
  it("lose points only on the axes live shows earn", () => {
    const [active, idle] = [0, 1].map((n) => score({ ...field[6].signals, shows: 200, idle: n }).scores);
    for (const axis of ["festival", "club", "geographic", "connectivity"] as const) expect(active[axis]! - idle[axis]!).toBe(30);
    for (const axis of ["social", "streaming", "releases"] as const) expect(idle[axis]).toBe(active[axis]);
  });
});

describe("nextTrajectory", () => {
  const at = (overall: number, sa = 80, years = 12, source = "computed", scored_at = "2025-12-01T00:00:00+00:00") =>
    nextTrajectory({ overall, scene_authority: sa, yearsActive: years }, [{ scored_at, overall: 80, source }], "2026-12-25", "BREAKOUT");
  it("uses the year-on-year change", () => {
    expect([at(85), at(82), at(81), at(80, 85), at(77)]).toEqual(["SURGING", "RISING", "STEADY", "LEGACY", null]);
  });
  it("keeps the current badge without a computed row from a year ago", () => {
    expect(at(90, 80, 12, "seed")).toBe("BREAKOUT");
    expect(at(90, 80, 12, "computed", "2026-06-01T00:00:00+00:00")).toBe("BREAKOUT");
  });
});
