import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getLeaderboard } from "@/lib/data";
import { Comparison } from "./Comparison";
import { matchup } from "./matchup";

const description = "Put any two electronic music artists side by side across eight axes and see who leads where.";

export const metadata: Metadata = {
  title: "Compare artists",
  description,
  alternates: { canonical: "/compare" },
};

type Query = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export default async function ComparePage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const [a, b] = [one(query.a), one(query.b)];
  const leaderboard = await getLeaderboard();
  const match = matchup(leaderboard, a, b);
  // A complete pair has one address: the shareable path.
  if ((a || b) && match.a && match.b && !match.problem) {
    redirect(`/compare/${match.a.slug}/${match.b.slug}`);
  }
  return <Comparison leaderboard={leaderboard} match={match} />;
}
