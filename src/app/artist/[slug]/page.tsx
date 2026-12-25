import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Hero } from "@/components/profile/Hero";
import { getArtistBundle, getLeaderboard } from "@/lib/data";
import { plural } from "@/lib/format";
import { tierOf } from "@/lib/scoring";
import { buildProfile, isOnTour } from "@/lib/stats";
import { ArtistProfile } from "./ArtistProfile";

export const revalidate = 3600;

type Props = { params: Promise<{ slug: string }> };

const todayUtc = () => new Date().toISOString().slice(0, 10);

export async function generateStaticParams() {
  return (await getLeaderboard()).map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const bundle = await getArtistBundle((await params).slug);
  if (!bundle) return { title: "Artist not found" };
  const { artist, gigs } = bundle;
  const today = todayUtc();
  const played = gigs.filter((g) => g.date < today);
  const countries = new Set(played.map((g) => g.venue_country).filter(Boolean)).size;
  const { overall } = artist.score;
  const description = [
    `${artist.name} rates ${overall} (${tierOf(artist.score).label.toLowerCase()}), #${artist.rank} on headlin.ing.`,
    played.length ? `${plural(played.length, "show")} in ${plural(countries, "country", "countries")}, with tour map, billing history and network.` : "",
  ].join(" ").trim();
  return { title: artist.name, description, openGraph: { title: artist.name, description, type: "profile" } };
}

export default async function ArtistPage({ params }: Props) {
  const bundle = await getArtistBundle((await params).slug);
  if (!bundle) notFound();
  const { artist, gigs, leaderboard, audience, tracks } = bundle;
  const today = todayUtc();
  return (
    <main>
      <Hero artist={artist} onTour={artist.is_touring !== false && isOnTour(gigs, today)} total={leaderboard.length} />
      <ArtistProfile
        key={artist.slug} artist={artist} leaderboard={leaderboard} profile={buildProfile(bundle, today)}
        audience={audience} tracks={tracks}
      />
    </main>
  );
}
