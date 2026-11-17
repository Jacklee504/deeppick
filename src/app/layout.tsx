import type { Metadata } from "next";
import { Press_Start_2P } from "next/font/google";
import "./globals.css";
import { PixelSprite } from "@/components/PixelArt";
import { SPRITES } from "@/lib/pixel-sprites";

/* Retro display face for headings, scores and badges (body text stays sans). */
const pixelFont = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-pixel",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3030"),
  title: {
    default: "Deep Pick — daily games",
    template: "%s — Deep Pick",
  },
  description: "Daily browser games. Rarity: one correct answer each, less obvious answers score more.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={pixelFont.variable}>
      <body>
        <div className="aurora" aria-hidden="true" />
        <div className="starfield" aria-hidden="true">
          <span className="stars-a" />
          <span className="stars-b" />
        </div>
        <header className="site-header">
          <nav aria-label="Main">
            <a href="/" className="brand">
              <PixelSprite sprite={SPRITES.pick} size={16} className="brand-sprite" />
              Deep Pick
            </a>
            <a href="/rarity">Rarity</a>
            <a href="/rarity/collection">Collection</a>
            <a href="/rarity/archive">Archive</a>
            <a href="/plus">Plus</a>
          </nav>
        </header>
        <main id="main">{children}</main>
      </body>
    </html>
  );
}
