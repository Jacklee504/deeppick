import type { Metadata } from "next";
import "./globals.css";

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
    <html lang="en">
      <body>
        <div className="aurora" aria-hidden="true" />
        <header className="site-header">
          <nav aria-label="Main">
            <a href="/" className="brand">Deep Pick</a>
            <a href="/rarity">Rarity</a>
            <a href="/rarity/collection">Collection</a>
            <a href="/rarity/archive">Archive</a>
          </nav>
        </header>
        <main id="main">{children}</main>
      </body>
    </html>
  );
}
