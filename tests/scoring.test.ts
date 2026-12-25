import { describe, expect, it } from "vitest";
import seed from "../data/seed/artists.json";
import { computeOverall } from "@/lib/scoring";

const overall = (slug: string) => computeOverall(seed.find((a) => a.slug === slug)!.scores).overall;

describe("computeOverall", () => {
  it("keeps elite specialists above the floor", () => {
    expect(overall("ricardo-villalobos")).toBe(82);
    expect(overall("vtss")).toBe(78);
  });
  it("matches the weighted score when no floor applies", () => {
    expect(overall("dom-dolla")).toBe(88);
  });
});
