import { describe, expect, it } from "vitest";
import festivals from "../data/seed/festival-credibility.json";
import venues from "../data/seed/venue-credibility.json";
import {
  collectInputs, CURVES, idleness, nextTrajectory, referenceLookup, scoreAxes,
  type AxisInputs, type ScoreGig, type ScoringContext,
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

const ctx: ScoringContext = {
  today: "2026-12-25",
  venueScore: (name, city) => venue(name, city) ?? 50,
  festivalScore: (name) => festival(name) ?? 60,
  ratingOf: (name) => (name === "Tracked" ? 80 : null),
};
const artist = { name: "Me", origin: "UK", instagram_followers: null, soundcloud_followers: null, spotify_monthly_listeners: null, total_streams: null };
const gig = (g: Partial<ScoreGig>): ScoreGig => ({
  date: "2026-06-01", venue_name: "Fabric", venue_city: "London", venue_country: "UK", event_name: null,
  billing_position: null, gig_type: "club", co_artists: [], ...g,
});

describe("collectInputs", () => {
  it("ignores future gigs and unknown billing", () => {
    const i = collectInputs(artist, [
      gig({ date: "2027-01-01" }),
      gig({ gig_type: "festival", event_name: "Coachella 2026", billing_position: null }),
      gig({ gig_type: "festival", event_name: "Coachella 2026", billing_position: "headliner" }),
    ], [], ctx);
    expect(i.gigs).toBe(2);
    const unknown = collectInputs(artist, [gig({ gig_type: "festival" })], [], ctx).festivalHeadlinerPct;
    expect(unknown).toBe(0.5);
    expect(i.festivalHeadlinerPct).toBeGreaterThan(unknown);
  });
  it("finds residencies, travel and distinct co-artists", () => {
    const i = collectInputs(artist, [
      gig({ date: "2025-01-01", co_artists: ["Tracked", "Me"] }), gig({ date: "2025-02-01", co_artists: ["TRACKED", "Other"] }),
      gig({ date: "2025-03-01" }), gig({ venue_country: "Brazil" }),
    ], [], ctx);
    expect(i).toMatchObject({ residencies: 1, countries: 2, continents: 2, awayPct: 0.25, lineups: 2, coArtists: 2 });
  });
});

const base: AxisInputs = {
  gigs: 200, festivalGigs: 60, festivalsPerYear: 10, festivalCredibility: 70, festivalHeadlinerPct: 0.4, festivalMomentum: 0.5,
  clubGigs: 120, clubCredibility: 60, clubVenues: 70, residencies: 2, countries: 20, continents: 4, countryEntropy: 2, awayPct: 0.4,
  lineups: 80, coArtists: 200, b2bs: 1, collaborators: 5, coArtistRating: 80, releases: 30, releasesPerYear: 3,
  chartingReleases: 4, releaseLabels: 5, instagram: 500_000, soundcloud: 300_000, spotify: 1_000_000, totalStreams: 100_000_000, idle: 0,
};

describe("curves", () => {
  it("never fall when any input rises, and stay within 0-100", () => {
    for (const [axis, curve] of Object.entries(CURVES)) {
      for (const key of (Object.keys(base) as (keyof AxisInputs)[]).filter((k) => k !== "idle")) {
        const unit = key === "awayPct" || key === "festivalHeadlinerPct" || key === "festivalMomentum";
        const steps = [0.3, 0.7, 1, 1.2].map((m) => curve.score({ ...base, [key]: unit ? Math.min(1, m) : base[key]! * m }));
        for (let s = 1; s < steps.length; s++) expect(steps[s], `${axis}/${key}`).toBeGreaterThanOrEqual(steps[s - 1]);
        expect(Math.max(...steps)).toBeLessThanOrEqual(100);
      }
    }
  });
  it("follow the documented listener benchmarks", () => {
    const at = (spotify: number) => CURVES.streaming.score({ ...base, spotify, totalStreams: null });
    expect(at(9_000_000)).toBeGreaterThan(90);
    expect(Math.abs(at(5_600_000) - 85)).toBeLessThan(2);
    expect(Math.abs(at(2_000_000) - 72)).toBeLessThan(2);
    expect(Math.abs(at(400_000) - 52)).toBeLessThan(2);
  });
});

describe("scoreAxes", () => {
  const seed = { festival: 90, club: 95, social: 45, streaming: 35, releases: 80, geographic: 78, connectivity: 82, scene_authority: 98 };
  it("keeps the hand score, marked seed, when there isn't enough data", () => {
    const { scores, sources } = scoreAxes({ ...base, festivalGigs: 1, instagram: null, soundcloud: null, spotify: null }, seed);
    expect(scores).toMatchObject({ festival: 90, social: 45, streaming: 35, scene_authority: 98 });
    expect(sources).toMatchObject({ festival: "seed", streaming: "seed", club: "computed", scene_authority: "seed" });
  });
  it("doesn't build the social score from Spotify alone", () => {
    const followers = { ...base, instagram: null, soundcloud: null };
    expect(scoreAxes(followers, seed).sources.social).toBe("seed");
    expect(scoreAxes({ ...followers, soundcloud: 300_000 }, seed).sources.social).toBe("computed");
  });
  it("trusts thin data less", () => {
    const gap = (clubGigs: number) => {
      const i = { ...base, clubGigs };
      return Math.abs(scoreAxes(i, { club: 100 }).scores.club! - 100) / (100 - CURVES.club.score(i));
    };
    expect(gap(12)).toBeLessThan(0.2);
    expect(gap(600)).toBeGreaterThan(0.6);
  });
  it("leaves an axis out when it has neither data nor a hand score", () => {
    expect(scoreAxes(base, {}).scores.scene_authority).toBeUndefined();
    expect(scoreAxes(base, {}).scores.club).toBe(Math.round(CURVES.club.score(base)));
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
    const seed = { scene_authority: 94 };
    const [active, idle] = [0, 1].map((n) => scoreAxes({ ...base, idle: n }, seed).scores);
    for (const axis of ["festival", "club", "geographic", "connectivity"] as const) expect(idle[axis]).toBe(active[axis]! - 30);
    for (const axis of ["social", "streaming", "releases", "scene_authority"] as const) expect(idle[axis]).toBe(active[axis]);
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
