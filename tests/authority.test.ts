import { describe, expect, it } from "vitest";
import { authoritySignals, fitAuthority, type AuthoritySignals } from "@/lib/authority";

const gig = (date: string, co_artists: string[] = [], gig_type: "club" | "festival" = "club") =>
  ({ date, gig_type, venue_name: "Room", venue_city: null, co_artists });
const ctx = { handScore: new Map([["carl cox", 98], ["fisher", 68]]), venueScore: () => 70 };
const nights = (co: string[]) => Array.from({ length: 30 }, (_, i) => gig(`20${10 + (i % 15)}-05-01`, co));

describe("authoritySignals", () => {
  it("needs enough shows", () => {
    expect(authoritySignals("A", [gig("2024-01-01")], "2026-01-01", ctx)).toBeNull();
  });
  it("ignores shows that haven't happened and the artist's own name", () => {
    const base = authoritySignals("A", nights([]), "2026-01-01", ctx);
    expect(authoritySignals("A", [...nights(["A"]), gig("2027-01-01", ["Carl Cox"])], "2026-01-01", ctx)).toEqual(base);
  });
  it("moves with the company an artist keeps, less so on huge lineups", () => {
    const company = (co: string[]) => authoritySignals("A", nights(co), "2026-01-01", ctx)!.company;
    const crowd = Array.from({ length: 200 }, (_, i) => `Act ${i}`);
    expect(company(["Carl Cox"])).toBeGreaterThan(company(["Carl Cox", ...crowd]));
    expect(company(["Carl Cox", ...crowd])).toBeGreaterThan(company([]));
    expect(company(["Fisher"])).toBeLessThan(company([]));
  });
});

describe("fitAuthority", () => {
  const at = (years: number): AuthoritySignals => ({ years, venues: 60 + years, clubShare: 0.5, company: 80 });
  const estimate = fitAuthority([1, 2, 3, 4, 5, 6, 7, 8].map((y) => ({ signals: at(y), score: 60 + 4 * y })));
  it("follows the hand scores and stays within them", () => {
    expect(estimate(at(4.5))).toBe(78);
    expect(estimate(at(8))).toBeGreaterThan(estimate(at(2)));
    expect(estimate(at(100))).toBe(97);
    expect(estimate(at(-100))).toBe(50);
  });
});
