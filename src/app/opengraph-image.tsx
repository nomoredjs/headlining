import { ImageResponse } from "next/og";
import { ink } from "@/components/Badges";
import { OG_SIZE, OgFrame, OgLogo, ogFonts } from "@/components/site/og";
import { getLeaderboard } from "@/lib/data";
import { getTier } from "@/lib/scoring";

export const alt = "headlin.ing: electronic music artists, ranked";
export const size = OG_SIZE;
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Image() {
  const [artists, fonts] = await Promise.all([getLeaderboard(), ogFonts()]);
  return new ImageResponse(
    (
      <OgFrame>
        <OgLogo size={84} />
        <div style={{ display: "flex", marginTop: 6, fontFamily: "JetBrains Mono", fontSize: 26, color: "#A0A0A0" }}>
          {`${artists.length} electronic music artists, ranked across 8 axes`}
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: "auto" }}>
          {artists.slice(0, 5).map((a) => (
            <div
              key={a.slug}
              style={{ display: "flex", alignItems: "center", borderTop: "1px solid #333333", padding: "9px 0", fontSize: 38 }}
            >
              <span style={{ width: 70, color: "#888888" }}>{a.rank}</span>
              <span style={{ flexGrow: 1 }}>{a.name}</span>
              <span style={{ color: ink(getTier(a.score.overall).color) }}>{a.score.overall}</span>
            </div>
          ))}
        </div>
      </OgFrame>
    ),
    { ...size, fonts },
  );
}
