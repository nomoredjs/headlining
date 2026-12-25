import type { Metadata } from "next";
import { getLeaderboard } from "@/lib/data";
import { Comparison } from "../../Comparison";
import { matchup } from "../../matchup";

type Props = { params: Promise<{ a: string; b: string }> };

// Next leaves dynamic segments percent-encoded, and a malformed one must not crash the page.
function decode(segment: string) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

async function load(params: Props["params"]) {
  const { a, b } = await params;
  const leaderboard = await getLeaderboard();
  return { leaderboard, match: matchup(leaderboard, decode(a), decode(b)) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { a, b, problem } = (await load(params)).match;
  if (!a || !b || problem) return { title: "Compare artists", robots: { index: false } };
  // Both orders show the same facts, so search engines get one of them.
  const [first, second] = a.rank < b.rank ? [a, b] : [b, a];
  return {
    title: `${a.name} vs ${b.name}`,
    description: `${a.name} (${a.score.overall} overall) and ${b.name} (${b.score.overall} overall) compared across eight axes: festivals, clubs, streaming, scene authority and more.`,
    alternates: { canonical: `/compare/${first.slug}/${second.slug}` },
  };
}

export default async function ComparePairPage({ params }: Props) {
  const { leaderboard, match } = await load(params);
  return <Comparison leaderboard={leaderboard} match={match} />;
}
