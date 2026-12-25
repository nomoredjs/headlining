import { describe, expect, it } from "vitest";
import roster from "../data/seed/artists.json";
import records from "../data/seed/b2bs.json";
import instagram from "../data/seed/instagram.json";
import { b2bPartners, fold } from "@/lib/b2b";

const gig = (date: string, more: object) => ({
  date, venue_name: "Room", event_name: null, gig_type: "club" as const, co_artists: [], source_url: "https://gig", ...more,
});
const record = (artists: string[], event: string | null, year: number | null) => ({ artists, event, year, source_url: "https://src" });

describe("b2bPartners", () => {
  it("reads records and gig titles, and names everyone in a b3b", () => {
    const found = b2bPartners("Tiësto", [
      gig("2024-05-01", { event_name: "Tiesto B2B Friend (Late Show)" }),
      gig("2023-05-01", { gig_type: "festival", event_name: "Big Fest 2023", co_artists: ["Other b2b TIËSTO", "X b2b Y"] }),
    ], [record(["A", "Tiësto", "B"], "Fest", 2026), record(["A", "C"], "Fest", 2026)]);
    expect(found.map((p) => [p.name, p.sets[0].event, p.sets[0].year])).toEqual([
      ["A", "Fest", 2026], ["B", "Fest", 2026], ["Friend", "Room", 2024], ["Other", "Big Fest", 2023],
    ]);
  });
  it("counts a set found in both places once, and sorts by sets then year", () => {
    const found = b2bPartners("Me", [gig("2026-03-21", { gig_type: "festival", event_name: "Time Warp Germany 2026", co_artists: ["Me b2b Pal"] })],
      [record(["Me", "Pal"], "Time Warp", 2026), record(["Me", "Pal"], "Fest", null), record(["Me", "New"], "Fest", 2026)]);
    expect(found.map((p) => [p.name, p.sets.map((s) => s.year)])).toEqual([["Pal", [2026, null]], ["New", [2026]]]);
  });
});

describe("collected data", () => {
  const names = new Set(roster.map((a) => fold(a.name)));
  it("has a source, a plausible year and one of our artists on every B2B", () => {
    for (const r of records) {
      expect(r.artists.length).toBeGreaterThan(1);
      expect(r.artists.some((a) => names.has(fold(a))), r.artists.join()).toBe(true);
      expect(r.source_url).toMatch(/^https:\/\//);
      if (r.year) expect(r.year).toBeGreaterThan(1990);
    }
  });
  it("lists each B2B once", () => {
    const keys = records.map((r) => `${r.artists.map(fold).sort()}|${r.event}|${r.year}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("has at most one Instagram account per artist, all on the roster", () => {
    const slugs = new Set(roster.map((a) => a.slug));
    expect(new Set(instagram.accounts.map((a) => a.artist)).size).toBe(instagram.accounts.length);
    for (const a of instagram.accounts) expect(slugs.has(a.artist), a.artist).toBe(true);
  });
});
