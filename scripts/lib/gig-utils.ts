import type { Billing, GigType } from "../../src/lib/types";

const FESTIVAL_NAMES = [
  "tomorrowland", "coachella", "ultra music", "ultra europe", "ultra miami", "edc", "electric daisy carnival",
  "dekmantel", "sonar", "sónar", "movement", "creamfields", "crssd", "ade", "awakenings", "time warp",
  "primavera", "glastonbury", "parklife", "loveland", "sziget", "exit festival", "junction 2",
  "burning man", "day zero", "portola", "festival", "fest",
];
const STADIUMS = ["stadium", "estadio", "stade", "stadion", "ballpark"];
const ARENAS = [
  "madison square garden", "msg", "o2", "the o2", "alexandra palace", "ally pally", "wembley", "forum",
  "arena", "warehouse project", "depot mayfield", "amphitheater", "amphitheatre", "red rocks", "coliseum",
  "colosseum", "accor arena", "pavilion", "garden arena", "sphere",
];

/** Whole-word match, so "ade" doesn't fire on "Palisades" or "exit" on "Exit 9". */
const mentions = (text: string, terms: string[]) =>
  terms.some((t) => new RegExp(`(^|[^\\p{L}\\p{N}])${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`, "iu").test(text));

export function inferGigType(eventName: string, venueName: string): GigType {
  if (mentions(eventName, FESTIVAL_NAMES)) return "festival";
  if (mentions(venueName, STADIUMS)) return "stadium";
  if (mentions(venueName, ARENAS)) return "arena";
  if (mentions(venueName, ["festival"])) return "festival";
  return "club";
}

/**
 * Billing from published lineup order. Songkick lists the biggest names first, so this is
 * an estimate. Returns null when there's no order to read, e.g. a festival whose lineup
 * we haven't fetched. A concert listing the artist alone is their own show.
 */
export function inferBilling(kind: "concert" | "festival", position: number | null, size: number | null): Billing | null {
  if (!position || !size) return null;
  if (kind === "concert") return position === 1 ? "headliner" : "support";
  if (size < 2) return null;
  if (position <= 3 || position / size <= 0.1) return "headliner";
  if (position / size <= 0.3) return "sub-headliner";
  return "mid-card";
}
