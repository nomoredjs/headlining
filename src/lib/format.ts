// Fixed locale and UTC so server and browser render the same string.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const compactFormat = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

export const compact = (n: number): string => compactFormat.format(n);

export const plural = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** "2025-03-07" to "Mar 7" */
export const formatDay = (date: string): string => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8, 10))}`;

/** "2025-03-07" to "Mar 7, 2025" */
export const formatDate = (date: string): string => `${formatDay(date)}, ${date.slice(0, 4)}`;

/** "2025-03-07" to "Mar 2025" */
export const formatMonth = (date: string): string => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;

/** Drops whatever the two dates share: "Mar 7 – 9", "Jul 2 – Sep 3", "Dec 30, 2024 – Jan 1, 2025" */
export function formatRange(from: string, to: string | null, withYear = false): string {
  if (!to || to === from) return withYear ? formatDate(from) : formatDay(from);
  if (from.slice(0, 4) !== to.slice(0, 4)) return `${formatDate(from)} – ${formatDate(to)}`;
  const end = from.slice(0, 7) === to.slice(0, 7) ? String(Number(to.slice(8, 10))) : formatDay(to);
  return `${formatDay(from)} – ${end}${withYear ? `, ${to.slice(0, 4)}` : ""}`;
}

export function initials(name: string): string {
  const words = name.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : name.slice(0, 2)).toUpperCase();
}
