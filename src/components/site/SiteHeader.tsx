import Link from "next/link";
import { getLeaderboard } from "@/lib/data";
import { NavLink } from "./NavLink";
import { SearchBox, type SearchItem } from "./SearchBox";

async function searchItems(): Promise<SearchItem[]> {
  try {
    const artists = await getLeaderboard();
    return artists.map((a) => ({
      slug: a.slug, name: a.name, origin: a.origin, genres: a.genres, overall: a.score.overall,
    }));
  } catch (err) {
    // The page itself reports the outage. Throwing here would take down the layout around it.
    console.error("Header search has no artists:", err);
    return [];
  }
}

export async function SiteHeader() {
  const items = await searchItems();
  return (
    <header className="sticky top-0 z-[100] h-[var(--header-h)] border-b border-border bg-bg/95 backdrop-blur-md">
      <div className="relative flex h-full items-center gap-3 px-4 max-[359px]:gap-1 sm:gap-5 sm:px-6">
        <Link href="/" className="shrink-0 text-xl font-bold tracking-tight max-[359px]:text-lg">
          <span className="text-accent">headlin</span>.ing
        </Link>
        <div className="flex-1" />
        {items.length > 0 && <SearchBox items={items} />}
        <nav aria-label="Main" className="flex items-center font-mono text-xs max-[359px]:text-[11px]">
          <NavLink href="/compare">compare</NavLink>
          <NavLink href="/" exact>leaderboard</NavLink>
        </nav>
      </div>
    </header>
  );
}
