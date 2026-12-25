import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  parseListeners, parseSongkickFollowers, parseSongs, parseSoundcloud, parseSpotifyPage, sameArtist,
} from "../scripts/lib/streaming";

// Fixtures are cut from the live pages of 2026-12-25.
const fixture = (name: string) => readFileSync(`tests/fixtures/${name}`, "utf8");

describe("kworb", () => {
  it("reads listeners from the first page, which has a peak rank column", () => {
    expect(parseListeners(fixture("kworb-listeners-1.html")).get("205i7E8fNVfojowcQSfK9m"))
      .toEqual({ monthly: 6_461_536, peak: 10_582_599 });
  });

  it("reads listeners from later pages, which don't", () => {
    const row = parseListeners(fixture("kworb-listeners-later.html")).get("144HzhpLjcR9k37w5Ico9B")!;
    expect(row.monthly).toBe(657_925);
    expect(row.peak).toBeGreaterThanOrEqual(row.monthly);
  });

  it("reads totals and tracks", () => {
    const songs = parseSongs(fixture("kworb-songs.html"));
    expect(songs).toMatchObject({ artist: "Dom Dolla", asOf: "2026-12-17", total: 1_563_669_695, daily: 709_858 });
    expect(songs.tracks.slice(0, 2)).toEqual([
      { spotifyId: "59QDyqLww2pxyg9ijOPO7f", title: "Rhyme Dust", streams: 208_429_239, daily: 57_306, isFeature: true },
      { spotifyId: "3mx1XqIfnui1mwpHOPbZrB", title: "Saving Up", streams: 199_181_152, daily: 67_804, isFeature: false },
    ]);
  });

  it("returns nulls, not zeros, for a page it can't read", () => {
    expect(parseSongs("<html></html>")).toEqual({ artist: "", asOf: null, total: null, daily: null, tracks: [] });
    expect(parseListeners("<html></html>").size).toBe(0);
  });
});

it("reads rounded listeners from a Spotify page", () => {
  const page = (d: string) => `<meta property="og:title" content="Seth Troxler"/><meta property="og:description" content="${d}"/>`;
  expect(parseSpotifyPage(page("Artist · 227.9K monthly listeners."))).toEqual({ artist: "Seth Troxler", monthly: 227_900 });
  expect(parseSpotifyPage(page("Artist · 6.5M monthly listeners.")).monthly).toBe(6_500_000);
  expect(parseSpotifyPage(page("Artist")).monthly).toBeNull();
});

it("takes the profile owner from a SoundCloud page, not other users on it", () => {
  const html = `{"followers_count":19,"username":"someone"},{"followers_count":838541,"username":"solomun"}`;
  expect(parseSoundcloud(html)).toEqual({ artist: "solomun", followers: 838_541 });
  expect(parseSoundcloud("")).toEqual({ artist: "", followers: null });
});

it("reads Songkick followers", () => {
  expect(parseSongkickFollowers("<div>260,309 fans get concert alerts for this artist.</div>")).toBe(260_309);
  expect(parseSongkickFollowers("<div></div>")).toBeNull();
});

it("matches artist names across styling, and nothing else", () => {
  expect(sameArtist("⠶ Dom Dolla ⠶", "Dom Dolla")).toBe(true);
  expect(sameArtist("MichaelBibi", "Michael Bibi")).toBe(true);
  expect(sameArtist("KETTAMA (G-TOWN FOREVER)", "KETTAMA")).toBe(true);
  expect(sameArtist("aleksander-vinter", "Deborah De Luca")).toBe(false);
  expect(sameArtist("", "Dom Dolla")).toBe(false);
});
