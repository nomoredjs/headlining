import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { loadPage, parseAwards, parseIdentity, parseReleases } from "../scripts/lib/wikipedia";

// Infobox, singles and three awards tables from the live article, 2026-12-25.
const $ = loadPage(readFileSync("tests/fixtures/wikipedia-dom-dolla.html", "utf8"));
const releases = parseReleases($, "Dom Dolla", { awards: parseAwards($) });
const find = (title: string) => releases.find((r) => r.title === title)!;

it("reads the infobox", () => {
  expect(parseIdentity($, "Dom Dolla")).toMatchObject({ realName: "Dominic Louis Matheson", born: "January 18, 1992" });
});

it("reads years that span several rows, guests, peaks and certifications", () => {
  expect(releases).toHaveLength(22);
  expect(find("Rhyme Dust")).toMatchObject({
    release_year: 2023, release_type: "single", collaborators: ["MK"],
    chart_positions: { AUS: 32, UK: 63, "US Dance": 9 },
  });
  expect(find("Rhyme Dust").certifications).toContain("Platinum (ARIA)");
  expect(find("Danger Danger")).toMatchObject({ release_year: 2026, collaborators: ["Solomun", "Skepta"] });
});

it("stores wins as awards, and notes a nomination only where nothing was won", () => {
  expect(find("Dreamin'").awards).toContain("ARIA Award 2025: Best Dance/Electronic Release");
  expect(find("Dreamin'").notable).toBeNull();
  expect(find("Eat Your Man")).toMatchObject({ awards: [], is_award_nominated: true, notable: "ARIA Award nominee" });
});

it("doesn't repeat peaks or certifications in the note", () => {
  expect(releases.filter((r) => /#\d|Platinum|Gold/.test(r.notable ?? ""))).toEqual([]);
});
