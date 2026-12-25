"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { getTier } from "@/lib/scoring";
import { ink } from "../Badges";
import { search } from "./search";

export interface SearchItem {
  slug: string;
  name: string;
  origin: string | null;
  genres: string[];
  overall: number;
}

export function SearchBox({ items }: { items: SearchItem[] }) {
  const router = useRouter();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const results = search(items, query, 8);
  const showList = open && query.trim() !== "";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      setOpen(true);
      input.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const close = () => {
    setOpen(false);
    setQuery("");
    input.current?.blur();
  };
  const go = (slug: string) => {
    router.push(`/artist/${slug}`);
    close();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return close();
    if (!results.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((active + (e.key === "ArrowDown" ? 1 : results.length - 1)) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(results[active].slug);
    }
  };

  return (
    <>
      <button
        type="button"
        aria-label="Search artists"
        aria-expanded={open}
        onClick={() => input.current?.focus()}
        className="-mr-2 flex h-10 w-10 shrink-0 items-center justify-center text-muted hover:text-text sm:hidden"
      >
        <SearchIcon />
      </button>
      {/* On phones the field covers the header while it has focus. */}
      <div
        className={`sm:relative sm:z-auto sm:w-64 sm:bg-transparent sm:p-0 sm:opacity-100 ${
          open
            ? "absolute inset-0 z-10 flex items-center bg-bg px-4 sm:block"
            : "pointer-events-none absolute right-0 w-px overflow-hidden opacity-0 sm:pointer-events-auto sm:overflow-visible"
        }`}
      >
        <div className="relative w-full">
          <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted">
            <SearchIcon />
          </span>
          <input
            ref={input}
            type="text"
            role="combobox"
            aria-label="Search artists"
            aria-expanded={showList}
            aria-controls={`${id}-list`}
            aria-autocomplete="list"
            aria-activedescendant={showList && results.length ? `${id}-${active}` : undefined}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="go"
            placeholder="search artists"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={onKeyDown}
            className="h-9 w-full rounded-md border border-border-light bg-surface pl-9 pr-9 font-mono text-base text-text placeholder:text-muted focus:border-accent focus:outline-none sm:text-xs"
          />
          <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded border border-border-light px-1.5 font-mono text-[10px] text-muted sm:block">
            /
          </kbd>
          {open && (
            <button
              type="button"
              aria-label="Close search"
              onMouseDown={(e) => e.preventDefault()}
              onClick={close}
              className="absolute right-0 top-0 flex h-9 w-9 items-center justify-center font-mono text-lg text-muted sm:hidden"
            >
              ×
            </button>
          )}
          <ul
            id={`${id}-list`}
            role="listbox"
            aria-label="Artists"
            hidden={!showList}
            // Keeps focus in the field, so the click lands before the blur closes the list.
            onMouseDown={(e) => e.preventDefault()}
            className="absolute inset-x-0 top-full mt-2 overflow-hidden rounded-md border border-border-light bg-surface shadow-2xl sm:left-auto sm:w-80"
          >
            {results.map((item, i) => (
              <li
                key={item.slug}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseMove={() => setActive(i)}
                onClick={() => go(item.slug)}
                className={`flex cursor-pointer items-center gap-3 px-3 py-2 ${
                  i === active ? "bg-[#262626]" : ""
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{item.name}</span>
                  <span className="block truncate font-mono text-[11px] text-muted">
                    {[item.origin, item.genres.join(", ")].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="text-base font-bold" style={{ color: ink(getTier(item.overall).color) }}>
                  {item.overall}
                </span>
              </li>
            ))}
            {showList && !results.length && (
              <li role="option" aria-selected={false} aria-disabled className="px-3 py-3 font-mono text-xs text-muted">
                No artist matches “{query.trim()}”
              </li>
            )}
          </ul>
        </div>
      </div>
    </>
  );
}

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <circle cx="7" cy="7" r="4.5" />
      <path d="m10.5 10.5 3.5 3.5" strokeLinecap="round" />
    </svg>
  );
}
