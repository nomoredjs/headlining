"use client";

import { useRef, useSyncExternalStore } from "react";
import { Leaderboard } from "@/components/leaderboard/Leaderboard";
import { Gigs } from "@/components/profile/Gigs";
import { Network } from "@/components/profile/Network";
import { Overview } from "@/components/profile/Overview";
import { Releases } from "@/components/profile/Releases";
import type { Profile } from "@/lib/stats";
import type { AudienceStat, RankedArtist, TopTrack } from "@/lib/types";

const TABS = ["overview", "gigs", "releases", "network", "leaderboard"] as const;
type Tab = (typeof TABS)[number];

// The tab lives in ?tab=. Reading it from the window rather than useSearchParams keeps the
// overview in the prerendered HTML.
const TAB_CHANGE = "profile-tab-change";

function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener(TAB_CHANGE, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(TAB_CHANGE, onChange);
  };
}

function currentTab(): Tab {
  const tab = new URLSearchParams(window.location.search).get("tab");
  return TABS.find((t) => t === tab) ?? "overview";
}

export function ArtistProfile({ artist, leaderboard, profile, audience, tracks }: {
  artist: RankedArtist; leaderboard: RankedArtist[]; profile: Profile; audience: AudienceStat[]; tracks: TopTrack[];
}) {
  const tab = useSyncExternalStore(subscribe, currentTab, () => "overview" as const);
  const top = useRef<HTMLDivElement>(null);
  const buttons = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});

  const select = (next: Tab) => {
    if (next === tab) return;
    const url = new URL(window.location.href);
    if (next === "overview") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.pushState(null, "", url);
    window.dispatchEvent(new Event(TAB_CHANGE));
    // Deep in one tab, the next should still start from its top.
    if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const at = TABS.indexOf(tab);
    const next = {
      ArrowRight: (at + 1) % TABS.length, ArrowLeft: (at + TABS.length - 1) % TABS.length,
      Home: 0, End: TABS.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    select(TABS[next]);
    buttons.current[TABS[next]]?.focus();
  };

  const panels: Record<Tab, () => React.ReactNode> = {
    overview: () => <Overview artist={artist} profile={profile} leaderboard={leaderboard} audience={audience} tracks={tracks} />,
    gigs: () => <Gigs rows={profile.rows} places={profile.places} today={profile.today} name={artist.name} />,
    releases: () => (
      <Releases releases={profile.releases} summary={profile.releaseSummary} today={profile.today} name={artist.name} />
    ),
    network: () => <Network profile={profile} name={artist.name} />,
    leaderboard: () => <Leaderboard artists={leaderboard} highlightSlug={artist.slug} embedded />,
  };

  return (
    <>
      <div ref={top} className="scroll-mt-[var(--header-h)]" />
      <div
        role="tablist" aria-label={`${artist.name} sections`} onKeyDown={onKeyDown}
        className="sticky top-[var(--header-h)] z-[99] flex h-[var(--subnav-h)] overflow-x-auto border-b border-border bg-bg/95 px-1 backdrop-blur-md [scrollbar-width:none] sm:px-6"
      >
        {TABS.map((t) => (
          <button
            key={t} type="button" role="tab" id={`tab-${t}`} aria-controls={`panel-${t}`} aria-selected={t === tab}
            tabIndex={t === tab ? 0 : -1} ref={(el) => { buttons.current[t] = el; }} onClick={() => select(t)}
            className={`shrink-0 grow border-b-2 px-1.5 font-mono text-[11px] uppercase transition-colors -outline-offset-2 sm:grow-0 sm:px-5 sm:text-xs sm:tracking-[0.05em] ${
              t === tab ? "border-accent font-bold text-accent" : "border-transparent text-muted hover:text-text"
            }`}
          >
            {t}
          </button>
        ))}
      </div>
      {TABS.map((t) => (
        <div
          key={t} role="tabpanel" id={`panel-${t}`} aria-labelledby={`tab-${t}`} hidden={t !== tab}
          className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6"
        >
          {t === tab && panels[t]()}
        </div>
      ))}
    </>
  );
}
