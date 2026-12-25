import { getLeaderboard } from "@/lib/data";

export default async function Home() {
  const artists = await getLeaderboard();
  return <main>{artists.map((a) => <p key={a.id}>{a.rank} {a.name} {a.score.overall}</p>)}</main>;
}
