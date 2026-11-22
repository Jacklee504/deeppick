import type { Metadata, Viewport } from "next";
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
    default: "Deep Pick · The Descent",
    template: "%s – Deep Pick",
  },
  description: "Find rare answers, choose your route and get out with your haul before your torches run out.",
  openGraph: {
    type: "website",
    siteName: "Deep Pick",
    title: "The Descent · Deep Pick",
    description: "Six rooms, five torches and a vault worth risking your haul for.",
    images: [{ url: "/rarity/expedition/opengraph-image", width: 1200, height: 630, alt: "The Descent by Deep Pick" }],
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#0a1220",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={pixelFont.variable}>
      <body>
        <div className="aurora" aria-hidden="true" />
        <a href="#main" className="skip-link">Skip to content</a>
        <header className="site-header">
          <nav aria-label="Main">
            <a href="/" className="brand" aria-label="Deep Pick home">
              <PixelSprite sprite={SPRITES.helmet} size={20} className="brand-sprite" />
              <span className="brand-text">Deep Pick</span>
            </a>
            <a href="/rarity/expedition">The Descent</a>
            <a href="/rarity">Daily Dig</a>
            <a href="/rarity/collection">Find Chest</a>
            <a href="/rarity/archive">Past Digs</a>
            <a href="/plus">Plus</a>
          </nav>
        </header>
        <main id="main">{children}</main>
      </body>
    </html>
  );
}
