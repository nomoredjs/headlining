import Link from "next/link";
import { plural } from "@/lib/format";
import { BIG_LINEUP, type Profile } from "@/lib/stats";
import { CARD, Empty, Heading } from "./ui";

function Name({ name, slug }: { name: string; slug: string | null }) {
  return slug
    ? <Link href={`/artist/${slug}`} className="underline decoration-accent decoration-2 underline-offset-4 hover:text-accent-soft">{name}</Link>
    : <>{name}</>;
}

export function Network({ profile, name }: { profile: Profile; name: string }) {
  const { coArtists, b2bs, collabs, partners } = profile;
  const max = Math.max(1, ...coArtists.map((a) => a.shared));
  if (!coArtists.length && !b2bs.length && !collabs.length) {
    return (
      <Empty title="No connections yet">
        This is built from shared lineups, back-to-back sets and release credits. We don’t have any for {name} yet.
      </Empty>
    );
  }
  return (
    <div className="flex flex-col gap-8">
      {coArtists.length > 0 && (
        <section>
          <Heading className="mb-2">Top co-artists by shared lineups</Heading>
          <p className="mb-4 max-w-3xl font-mono text-[11px] leading-relaxed text-muted">
            From the {plural(profile.lineups, "show")} (of {profile.playedTotal.toLocaleString("en-US")} played) with a
            published lineup, {plural(profile.coArtistTotal, "artist")} in all. Bills with more than {BIG_LINEUP} acts
            say little about a connection, so they don’t count towards the ranking and are listed separately.
          </p>
          <ol className={`${CARD} divide-y divide-border px-4 py-1 sm:px-5`}>
            {coArtists.map((a) => (
              <li key={a.name} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 py-2.5 md:grid-cols-[11rem_minmax(0,1fr)_7rem_minmax(0,16rem)]">
                <span className="min-w-0 truncate text-sm font-semibold"><Name {...a} /></span>
                <span aria-hidden className="col-span-2 row-start-2 h-2 rounded-r bg-border md:col-span-1 md:row-start-auto">
                  <span className="block h-full rounded-r bg-accent" style={{ width: `${(a.shared / max) * 100}%` }} />
                </span>
                <span className="col-start-2 row-start-1 whitespace-nowrap text-right font-mono text-xs md:col-start-auto md:row-start-auto md:text-left">
                  <b>{a.shared}</b> <span className="text-muted">shared</span>
                </span>
                <span className="col-span-2 font-mono text-[11px] text-muted md:col-span-1">
                  {a.context}{a.big > 0 && ` · +${a.big} big ${a.big === 1 ? "bill" : "bills"}`}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {b2bs.length > 0 && (
        <section>
          <Heading className="mb-2">Back-to-back sets</Heading>
          <p className="mb-4 max-w-3xl font-mono text-[11px] leading-relaxed text-muted">
            From festival lineups and press, each linked to its source. Some were only announced, and there will be sets we missed.
          </p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {b2bs.map((p) => (
              <li key={p.name} className={`${CARD} p-4`}>
                <div className="text-sm font-bold"><Name {...p} /></div>
                <ul className="mt-1 font-mono text-[11px] leading-relaxed text-muted">
                  {p.sets.map((s) => {
                    const text = [s.event, s.year].filter(Boolean).join(", ") || "Date and place unknown";
                    return (
                      <li key={`${s.event}-${s.year}`}>
                        {s.url
                          ? <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-block py-1 underline decoration-border underline-offset-4 hover:text-text">{text}</a>
                          : text}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}
      {collabs.length > 0 && (
        <section>
          <Heading>Release collabs</Heading>
          <ul className="grid gap-3 sm:grid-cols-2">
            {collabs.map((c) => (
              <li key={`${c.who}-${c.what}`} className={`${CARD} p-4`}>
                <div className="text-sm font-bold"><Name name={c.who} slug={c.slug} /></div>
                <div className="mt-1 font-mono text-[11px] leading-relaxed text-muted">{c.what}</div>
                {c.when && <div className="mt-0.5 font-mono text-[11px] text-muted">{c.when}</div>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {partners.length > 0 && (
        <section>
          <Heading>Residency partners</Heading>
          <ul className="grid gap-3 sm:grid-cols-2">
            {partners.map((r) => (
              <li key={`${r.venue}-${r.city}`} className={`${CARD} border-l-[3px] border-l-purple p-4`}>
                <div className="text-sm font-bold">{r.venue}</div>
                <div className="mb-2 mt-1 font-mono text-[11px] text-muted">
                  {[r.city, plural(r.nights, "night"), r.years].filter(Boolean).join(" · ")}
                </div>
                <ul className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs">
                  {r.partners.map((p) => (
                    <li key={p.name}><Name {...p} /> <span className="text-muted">{p.shared}x</span></li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
