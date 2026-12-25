import type { Metadata } from "next";
import { Leaderboard } from "@/components/leaderboard/Leaderboard";
import { getLeaderboard } from "@/lib/data";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const artists = await getLeaderboard();
  return (
    <main className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6">
      <Leaderboard artists={artists} />
    </main>
  );
}
