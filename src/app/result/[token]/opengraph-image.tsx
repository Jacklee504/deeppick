import { ImageResponse } from "next/og";
import { getShare } from "@/server/services/share";

/**
 * Dynamic OG card for share links, built from the spoiler-free payload only:
 * game, puzzle number, date, total and five outcome marks. Never prompts,
 * answers or free text (handoff: "built from the spoiler-free text").
 * The page itself is noindex; this image contains the same information.
 */
export const alt = "Spoiler-free game result";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const MARK_DOT: Record<string, string> = {
  Found: "●",
  Passed: "○",
  "Timed out": "○",
  "Not recognised": "○",
  Miss: "○",
};

export default async function OgImage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const share = await getShare(token, undefined);
  const marks = share?.marks.map((m) => `${MARK_DOT[m.outcomeLabel] ?? "○"} ${m.outcomeLabel}`) ?? [];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 84px",
          background: "linear-gradient(135deg, #070a12 0%, #10182a 55%, #1a1030 100%)",
          color: "#eef2f8",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 30, color: "#97a3b6", letterSpacing: 2 }}>
            DEEP PICK · SPOILER-FREE RESULT
          </div>
          <div style={{ display: "flex", fontSize: 84, fontWeight: 800, marginTop: 18 }}>
            {share
              ? `${share.gameSlug === "rarity" ? "Rarity" : share.gameSlug} #${share.displayNumber}`
              : "Result unavailable"}
          </div>
          {share && (
            <div style={{ display: "flex", fontSize: 34, color: "#97a3b6", marginTop: 8 }}>
              {share.date} · {share.mode === "archive" ? "Archive run" : "Daily run"}
            </div>
          )}
        </div>
        {share ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", gap: 18, fontSize: 36 }}>
              {marks.map((m) => (
                <div key={m} style={{ display: "flex" }}>{m}</div>
              ))}
            </div>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 18 }}>
              <div style={{ display: "flex", fontSize: 110, fontWeight: 800 }}>
                {share.total}
              </div>
              <div style={{ display: "flex", fontSize: 44, color: "#97a3b6", paddingBottom: 14 }}>
                / {share.maxTotal}
              </div>
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", fontSize: 36, color: "#97a3b6" }}>
            This result link is not available.
          </div>
        )}
      </div>
    ),
    { ...size },
  );
}
