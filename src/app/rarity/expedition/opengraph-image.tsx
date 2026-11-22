import { ImageResponse } from "next/og";

export const alt = "The Descent by Deep Pick. Find rare answers and get out with your haul.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const terrain = [
  "DDDDDDDDDDDDDDDDDD",
  "DDDDDDDDDDDDEEDDDD",
  "DDDDDDDDDEEETTDDDD",
  "DDDDDDDEETT.TTTDDD",
  "DDDDDEEETT...TTDDD",
  "DDDDEETT.....TTDDD",
  "DDDETT.....L.TTDDD",
  "DDETT...P.LVLTTDDD",
  "DDTT....PPVVVLTTDD",
  "DDTT....PYVVVLPPTD",
  "DDTT...BBBVVVPBBTD",
  "DDTTTEEETTTPTBBTTD",
  "DDDTTTEEETTTTTTDDD",
  "DDDDDTTTEEETTDDDDD",
  "DDDDDDDTTTTDDDDDDD",
  "DDDDDDDDDDDDDDDDDD",
];

const inks: Record<string, string> = {
  D: "#101628", E: "#236772", T: "#19424e", ".": "#0c1020",
  L: "#9b83e0", V: "#7553ab", P: "#ffd281", Y: "#fff0bd", B: "#ab6b46",
};

export default function Image() {
  return new ImageResponse(
    <div style={{ position: "relative", display: "flex", width: "100%", height: "100%", background: "#0c1020", color: "#f9eccc" }}>
      <div style={{ position: "absolute", display: "flex", flexDirection: "column", right: 0, top: 38 }}>
        {terrain.map((row, y) => (
          <div key={y} style={{ display: "flex" }}>
            {[...row].map((cell, x) => (
              <div key={x} style={{ width: 34, height: 34, background: inks[cell] }} />
            ))}
          </div>
        ))}
      </div>
      <div style={{ position: "absolute", display: "flex", top: 34, left: 34, right: 34, bottom: 34, border: "2px solid #3b5960" }} />
      <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "flex-start", justifyContent: "center", paddingLeft: 85 }}>
        <div style={{ display: "flex", gap: 13, marginBottom: 27 }}>
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} style={{ width: 15, height: 15, background: index < 3 ? "#ffd281" : "#453b45" }} />
          ))}
        </div>
        <div style={{ fontFamily: "monospace", fontSize: 29, letterSpacing: 7, color: "#ffd281" }}>DEEP PICK</div>
        <div style={{ fontSize: 112, lineHeight: 1.1, fontWeight: 800, letterSpacing: -7 }}>The Descent</div>
        <div style={{ fontSize: 39, marginTop: 23 }}>Find a rare answer.</div>
        <div style={{ fontSize: 39, color: "#ffd281" }}>Get out with your haul.</div>
      </div>
    </div>,
    size,
  );
}
