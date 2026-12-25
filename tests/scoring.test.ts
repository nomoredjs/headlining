import { describe, expect, it } from "vitest";
import seed from "../data/seed/artists.json";
import { computeOverall } from "@/lib/scoring";
import type { AxisScores } from "@/lib/axis-scores";

const scoresOf = (slug: string) => seed.find((a) => a.slug === slug)!.scores as AxisScores;
const overall = (slug: string) => computeOverall(scoresOf(slug)).overall;

describe("computeOverall", () => {
  it("keeps elite specialists above the floor", () => {
    expect(overall("ricardo-villalobos")).toBe(82);
    expect(overall("vtss")).toBe(78);
  });
  it("drops the floor for inactive artists", () => {
    expect(computeOverall(scoresOf("ricardo-villalobos"), true)).toEqual({ raw: 74, overall: 74 });
  });
  it("matches the weighted score when no floor applies", () => {
    expect(overall("dom-dolla")).toBe(88);
  });
});
