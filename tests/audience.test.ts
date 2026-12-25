import { expect, it } from "vitest";
import { growth, latestAudience } from "@/lib/audience";
import type { AudienceStat } from "@/lib/types";

const row = (date: string, monthly_listeners: number | null, soundcloud_followers: number | null = null): AudienceStat => ({
  artist_id: "a", date, monthly_listeners, soundcloud_followers, peak_listeners: null, total_streams: null,
  daily_streams: null, streams_as_of: null, songkick_followers: null,
});

it("needs two readings a week apart before it claims growth", () => {
  expect(growth([], "monthly_listeners")).toBeNull();
  expect(growth([row("2026-12-25", 100)], "monthly_listeners")).toBeNull();
  expect(growth([row("2026-12-20", 90), row("2026-12-25", 100)], "monthly_listeners")).toBeNull();
});

it("compares with the reading closest to 30 days earlier", () => {
  const history = [row("2026-06-01", 10), row("2026-11-24", 80), row("2026-12-17", 95), row("2026-12-25", 100)];
  expect(growth(history, "monthly_listeners")).toEqual({ change: 20, since: "2026-11-24" });
});

it("skips days when a source had nothing", () => {
  const history = [row("2026-11-24", 80, 5), row("2026-12-25", null, 7)];
  expect(growth(history, "monthly_listeners")).toBeNull();
  expect(growth(history, "soundcloud_followers")).toEqual({ change: 2, since: "2026-11-24" });
  expect(latestAudience(history)).toMatchObject({ monthly_listeners: 80, soundcloud_followers: 7 });
});
