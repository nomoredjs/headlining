import { describe, expect, it } from "vitest";
import seed from "../data/seed/artists.json";
import { computeOverall } from "@/lib/scoring";

const overall = (slug: string) => computeOverall(seed.find((a) => a.slug === slug)!.scores).overall;

describe("computeOverall", () => {
  it("keeps elite specialists above the floor", () => {
    expect(overall("ricardo-villalobos")).toBe(82);
    expect(overall("vtss")).toBe(78);
  });
  it("drops the floor for inactive artists", () => {
    const { scores } = seed.find((a) => a.slug === "ricardo-villalobos")!;
    expect(computeOverall(scores, true)).toEqual({ raw: 74, overall: 74 });
  });
  it("matches the weighted score when no floor applies", () => {
    expect(overall("dom-dolla")).toBe(88);
  });
});
