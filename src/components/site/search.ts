const fold = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

interface Searchable { name: string; origin: string | null; genres: string[] }

/** Every word of the query has to appear somewhere in the name, origin or genres. */
export function matches(item: Searchable, query: string): boolean {
  const haystack = fold([item.name, item.origin ?? "", ...item.genres].join(" "));
  return fold(query).split(/\s+/).every((word) => haystack.includes(word));
}

/** Matches with names that start with the query first, then names that contain it. */
export function search<T extends Searchable>(items: T[], query: string, limit: number): T[] {
  const q = fold(query);
  if (!q) return [];
  const score = (item: T) => {
    const name = fold(item.name);
    if (name.startsWith(q)) return 0;
    if (name.split(/\s+/).some((word) => word.startsWith(q))) return 1;
    return name.includes(q) ? 2 : 3;
  };
  return items
    .filter((item) => matches(item, query))
    .sort((a, b) => score(a) - score(b))
    .slice(0, limit);
}
