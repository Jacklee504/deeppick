import { ImageResponse } from "next/og";
import { SPRITES, type SpriteDef } from "@/lib/pixel-sprites";

export const alt = "Relic Hunt by Deep Pick. Bank your points or risk them on a rarer answer.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  const compass: SpriteDef = SPRITES.relicCompass;

  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", background: "#121421", color: "#f1e9cf" }}>
      <div style={{ position: "absolute", display: "flex", top: 28, right: 28, bottom: 28, left: 28, border: "2px solid #585048" }} />
      <div style={{ position: "absolute", display: "flex", left: 70, bottom: 47, right: 70, height: 20, borderTop: "2px solid #585048" }} />
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", paddingLeft: 78 }}>
        <div style={{ fontFamily: "monospace", fontSize: 29, letterSpacing: 6, color: "#ffd484" }}>DEEP PICK</div>
        <div style={{ fontSize: 106, fontWeight: 800, letterSpacing: -4, marginTop: 15 }}>Relic Hunt</div>
        <div style={{ fontSize: 37, color: "#dfcbb2", marginTop: 17 }}>Bank your points or dig deeper.</div>
        <div style={{ fontFamily: "monospace", fontSize: 24, color: "#bba88e", marginTop: 46 }}>SIX SITES · RARE ANSWERS</div>
      </div>
      <div style={{ position: "absolute", top: 109, right: 73, display: "flex", flexDirection: "column", background: "#201c2a", border: "2px solid #635154" }}>
        {compass.rows.map((row, y) => (
          <div key={y} style={{ display: "flex" }}>
            {[...row].map((cell, x) => (
              <div key={x} style={{ width: 21, height: 21, backgroundColor: compass.map[cell] ?? "transparent" }} />
            ))}
          </div>
        ))}
      </div>
    </div>,
    size,
  );
}
