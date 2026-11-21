import { ImageResponse } from "next/og";
import { getShare } from "@/server/services/share";
import { dayTitle, tierInfo } from "@/lib/theme";

/**
 * Dynamic OG card for share links, built from the spoiler-free payload only:
 * game, puzzle number, date, total, rank title and five tier squares. Never
 * prompts, answers or free text (handoff: "built from the spoiler-free text").
 * The page itself is noindex; this image contains the same information.
 */
export const alt = "Spoiler-free Deep Pick result";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OgImage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const share = await getShare(token, undefined);
  const squares = share?.marks.map((m) => {
    const t = tierInfo(m.tierLabel);
    return { key: m.ordinal, color: t?.color ?? "#1e293b", label: t?.label ?? "No find" };
  }) ?? [];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 84px",
          background: "linear-gradient(160deg, #070a12 0%, #10182a 55%, #1d1236 100%)",
          color: "#eef2f8",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 28, color: "#97a3b6", letterSpacing: 4 }}>
            DEEP PICK · SPOILER-FREE RESULT
          </div>
          <div style={{ display: "flex", fontSize: 80, fontWeight: 800, marginTop: 14 }}>
            {share
              ? `${share.gameSlug === "rarity" ? "Rarity" : share.gameSlug} #${share.displayNumber}`
              : "Result unavailable"}
          </div>
          {share && (
            <div style={{ display: "flex", fontSize: 32, color: "#97a3b6", marginTop: 6 }}>
              {share.date} · {share.mode === "archive" ? "Archive run" : "Daily run"}
            </div>
          )}
        </div>
        {share ? (
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div style={{ display: "flex", gap: 16 }}>
                {squares.map((s) => (
                  <div
                    key={s.key}
                    style={{
                      display: "flex",
                      width: 92,
                      height: 92,
                      background: s.color,
                      border: "8px solid #17111f",
                      boxShadow: "8px 8px 0 rgba(0,0,0,0.5)",
                    }}
                  />
                ))}
              </div>
              <div style={{ display: "flex", fontSize: 30, color: "#fde68a", letterSpacing: 2 }}>
                {dayTitle(share.total).toUpperCase()}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 14 }}>
              <div style={{ display: "flex", fontSize: 150, fontWeight: 800, lineHeight: 1 }}>{share.total}</div>
              <div style={{ display: "flex", fontSize: 44, color: "#97a3b6", paddingBottom: 16 }}>/ {share.maxTotal}</div>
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
