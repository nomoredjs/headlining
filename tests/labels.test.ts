import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import crews from "../data/seed/crews.json";
import artists from "../data/seed/artists.json";
import { matchOwners, parseLabels } from "../scripts/lib/labels";

const labels = parseLabels(readFileSync("seed-labels.csv", "utf8"));
const label = (slug: string) => labels.find((l) => l.slug === slug)!;
const ownersOf = (slug: string) => matchOwners(label(slug).owners, artists, crews).map((a) => a.slug);

describe("parseLabels", () => {
  it("skips the junk header rows and keeps every label once", () => {
    expect(labels).toHaveLength(519);
    expect(labels[0]).toMatchObject({ name: "83", owners: ["G U A U"], based_in: "Spain" });
    expect(new Set(labels.map((l) => l.slug)).size).toBe(519);
  });
  it("flattens multi-line fields", () => {
    expect(label("44-label-group").name).toBe("44 Label Group");
    expect(label("aktivv").owners).toEqual(["CULT", "Elzer", "DAHVEED"]);
    expect(labels.some((l) => /\s{2}|[\n\r]|^\s|\s$/.test([l.name, ...l.owners].join("")))).toBe(false);
  });
  it("splits genres and treats placeholder owners as unknown", () => {
    expect(label("diynamic").genres).toEqual(["House", "Techno"]);
    expect(label("tresor-records").owners).toEqual([]);
  });
  it("keeps two labels that share a name", () => {
    expect(labels.filter((l) => l.name === "Lighthouse Records").map((l) => l.based_in)).toEqual(["France", "Netherlands"]);
  });
});

describe("matchOwners", () => {
  it("links tracked owners, including misspelt and co-owned ones", () => {
    expect(ownersOf("drumcode")).toEqual(["adam-beyer"]);
    expect(ownersOf("ismus")).toEqual(["charlotte-de-witte"]);
    expect(ownersOf("filth-on-acid")).toEqual(["reinier-zonneveld"]);
    expect(ownersOf("innervisions")).toEqual(["dixon"]);
  });
  it("links a group through its members", () => expect(ownersOf("keinemusik")).toEqual(["keinemusik"]));
  it("doesn't match on part of a name", () => {
    expect(label("love-attack").owners).toEqual(["Alan Dixon"]);
    expect(ownersOf("love-attack")).toEqual([]);
  });
});
