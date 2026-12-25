import type { RankedArtist } from "@/lib/types";

export interface Matchup {
  a: RankedArtist | null;
  b: RankedArtist | null;
  problem: string | null;
}

/**
 * Resolves the two slugs in the URL. A side left out is filled with the highest ranked artist
 * not already picked, so /compare opens on the top two. An unknown slug is never swapped for
 * someone else: that side stays empty and `problem` says why.
 */
export function matchup(leaderboard: RankedArtist[], slugA?: string, slugB?: string): Matchup {
  const find = (slug?: string) => leaderboard.find((x) => x.slug === slug) ?? null;
  const next = (taken?: string) => leaderboard.find((x) => x.slug !== taken) ?? null;

  const unknown = [slugA, slugB].filter((slug): slug is string => !!slug && !find(slug));
  if (unknown.length) {
    const names = unknown.map((slug) => `“${slug}”`).join(" or ");
    return { a: find(slugA), b: find(slugB), problem: `No artist found for ${names}. Pick another artist.` };
  }
  if (slugA && slugA === slugB) {
    return { a: find(slugA), b: null, problem: "That is the same artist twice. Pick someone to compare them with." };
  }

  const a = slugA ? find(slugA) : next(slugB);
  const b = slugB ? find(slugB) : next(a?.slug);
  return { a, b, problem: null };
}
