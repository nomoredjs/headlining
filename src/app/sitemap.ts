import type { MetadataRoute } from "next";
import { SITE_URL } from "@/components/site/config";
import { getLeaderboard } from "@/lib/data";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const artists = await getLeaderboard();
  const scoredAt = artists.map((a) => new Date(a.score.scored_at));
  const latest = scoredAt.length ? new Date(Math.max(...scoredAt.map(Number))) : undefined;
  return [
    { url: SITE_URL, lastModified: latest, priority: 1 },
    { url: `${SITE_URL}/compare`, lastModified: latest, priority: 0.5 },
    ...artists.map((a, i) => ({ url: `${SITE_URL}/artist/${a.slug}`, lastModified: scoredAt[i], priority: 0.8 })),
  ];
}
