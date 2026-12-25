import { notFound } from "next/navigation";
import { ImageResponse } from "next/og";
import { ink } from "@/components/Badges";
import { OG_SIZE, OgFrame, OgLogo, ogFonts } from "@/components/site/og";
import { getLeaderboard } from "@/lib/data";
import { AXIS_LABELS, getTier } from "@/lib/scoring";
import { AXES } from "@/lib/types";

export const alt = "Artist scorecard on headlin.ing";
export const size = OG_SIZE;
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [artists, fonts] = await Promise.all([getLeaderboard(), ogFonts()]);
  const artist = artists.find((a) => a.slug === slug);
  if (!artist) notFound();
  const { score } = artist;
  const tier = getTier(score.overall);
  const about = [artist.origin, artist.genres.join(", ")].filter(Boolean).join(" · ");

  return new ImageResponse(
    (
      <OgFrame>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column", flexShrink: 1, maxWidth: 820 }}>
            <div style={{ display: "flex", fontSize: artist.name.length > 16 ? 72 : 92, lineHeight: 1.05, letterSpacing: "-0.03em" }}>
              {artist.name}
            </div>
            <div style={{ display: "flex", marginTop: 14, fontFamily: "JetBrains Mono", fontSize: 24, color: "#A0A0A0" }}>
              {about}
            </div>
          </div>
          <div
            style={{
              display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
              width: 184, height: 184, borderRadius: 92, border: `8px solid ${tier.color}`, color: ink(tier.color),
            }}
          >
            <div style={{ display: "flex", fontSize: 80, lineHeight: 1 }}>{score.overall}</div>
            <div style={{ display: "flex", fontFamily: "JetBrains Mono", fontSize: 17, marginTop: 4 }}>{tier.label}</div>
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", marginTop: "auto" }}>
          {AXES.map((axis) => (
            <div key={axis} style={{ display: "flex", flexDirection: "column", width: 510, marginBottom: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "JetBrains Mono", fontSize: 22 }}>
                <span style={{ color: "#A0A0A0" }}>{AXIS_LABELS[axis].full}</span>
                <span>{score[axis]}</span>
              </div>
              <div style={{ display: "flex", height: 10, marginTop: 6, borderRadius: 5, background: "#262626" }}>
                <div
                  style={{
                    display: "flex", width: `${score[axis]}%`, borderRadius: 5,
                    background: score[axis] >= 90 ? "#FF3D00" : score[axis] >= 80 ? "#FF6B3D" : "#777777",
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
          <OgLogo size={36} />
          <div style={{ display: "flex", fontFamily: "JetBrains Mono", fontSize: 22, color: "#A0A0A0" }}>
            {`Ranked #${artist.rank}`}
          </div>
        </div>
      </OgFrame>
    ),
    { ...size, fonts },
  );
}
