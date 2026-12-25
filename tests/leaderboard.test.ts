import { describe, expect, it } from "vitest";
import { lead } from "@/app/compare/facts";
import { matchup } from "@/app/compare/matchup";
import { search } from "@/components/site/search";
import { sortArtists } from "@/components/leaderboard/sort";
import type { RankedArtist } from "@/lib/types";

const artist = (rank: number, slug: string, club: number, djmag: number | null) =>
  ({ rank, slug, name: slug, origin: null, genres: ["Techno"], djmag_2025_position: djmag, score: { overall: 90 - rank, club } }) as unknown as RankedArtist;

const board = [artist(1, "ann", 80, null), artist(2, "bé", 95, 40), artist(3, "cy ann", 80, 7)];
const slugs = (list: RankedArtist[]) => list.map((a) => a.slug);

describe("sortArtists", () => {
  it("breaks ties by overall rank in both directions", () => {
    expect(slugs(sortArtists(board, { key: "club", dir: "desc" }))).toEqual(["bé", "ann", "cy ann"]);
    expect(slugs(sortArtists(board, { key: "club", dir: "asc" }))).toEqual(["ann", "cy ann", "bé"]);
  });
  it("keeps unranked DJ Mag artists last either way", () => {
    expect(slugs(sortArtists(board, { key: "djmag", dir: "asc" }))).toEqual(["cy ann", "bé", "ann"]);
    expect(slugs(sortArtists(board, { key: "djmag", dir: "desc" }))).toEqual(["bé", "cy ann", "ann"]);
  });
});

describe("search", () => {
  it("ignores accents and puts names that start with the query first", () => {
    expect(slugs(search(board, "BE", 5))).toEqual(["bé"]);
    expect(slugs(search(board, "ann", 5))).toEqual(["ann", "cy ann"]);
    expect(search(board, "  ", 5)).toEqual([]);
  });
});

describe("matchup", () => {
  const pair = (a?: string, b?: string) => {
    const m = matchup(board, a, b);
    return [m.a?.slug, m.b?.slug, m.problem !== null];
  };
  it("fills open sides from the top of the board", () => {
    expect(pair()).toEqual(["ann", "bé", false]);
    expect(pair("ann")).toEqual(["ann", "bé", false]);
    expect(pair(undefined, "ann")).toEqual(["bé", "ann", false]);
  });
  it("never substitutes someone for an unknown or repeated slug", () => {
    expect(pair("nope", "bé")).toEqual([undefined, "bé", true]);
    expect(pair("nope")).toEqual([undefined, undefined, true]);
    expect(pair("bé", "bé")).toEqual(["bé", undefined, true]);
  });
});

it("lead treats a missing value as no contest", () => {
  expect(lead({ a: 5, b: null })).toBe(0);
  expect(lead({ a: 9, b: 41, lowerWins: true })).toBeGreaterThan(0);
});
