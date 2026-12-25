import type { Axis, RankedArtist } from "@/lib/types";

export type SortKey = "name" | "overall" | "djmag" | Axis;
export interface Sort { key: SortKey; dir: "asc" | "desc" }

export const DEFAULT_SORT: Sort = { key: "overall", dir: "desc" };

/** Names and chart positions read best from the top, scores from the highest. */
export const firstDirection = (key: SortKey): Sort["dir"] =>
  key === "name" || key === "djmag" ? "asc" : "desc";

function value(a: RankedArtist, key: Exclude<SortKey, "name">): number | null {
  if (key === "djmag") return a.djmag_2025_position;
  // Rank already breaks ties on the unrounded score, so reversing it reverses the table exactly.
  if (key === "overall") return -a.rank;
  return a.score[key];
}

/** Artists without a value stay last in both directions. Ties fall back to overall rank. */
export function sortArtists(artists: RankedArtist[], { key, dir }: Sort): RankedArtist[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...artists].sort((a, b) => {
    if (key === "name") return sign * a.name.localeCompare(b.name);
    const va = value(a, key);
    const vb = value(b, key);
    if (va === null || vb === null) return Number(va === null) - Number(vb === null) || a.rank - b.rank;
    return sign * (va - vb) || a.rank - b.rank;
  });
}
