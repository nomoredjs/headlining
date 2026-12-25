import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { SITE_NAME } from "./config";

export const OG_SIZE = { width: 1200, height: 630 };

export async function ogFonts() {
  const [sans, mono] = await Promise.all([
    readFile(join(process.cwd(), "src/components/site/fonts/SpaceGrotesk-Bold.ttf")),
    readFile(join(process.cwd(), "src/components/site/fonts/JetBrainsMono-Bold.ttf")),
  ]);
  return [
    { name: "Space Grotesk", data: sans, weight: 700 as const, style: "normal" as const },
    { name: "JetBrains Mono", data: mono, weight: 700 as const, style: "normal" as const },
  ];
}

export function OgFrame({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        width: "100%", height: "100%", display: "flex", flexDirection: "column",
        background: "#0A0A0A", color: "#F5F5F5", fontFamily: "Space Grotesk",
        padding: "44px 64px", borderTop: "10px solid #FF3D00",
      }}
    >
      {children}
    </div>
  );
}

const [stem, tld] = SITE_NAME.split(".");

export function OgLogo({ size }: { size: number }) {
  return (
    <div style={{ display: "flex", fontSize: size, letterSpacing: "-0.03em" }}>
      <span style={{ color: "#FF3D00" }}>{stem}</span>
      <span>.{tld}</span>
    </div>
  );
}
