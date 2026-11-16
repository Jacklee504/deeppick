import type { MetadataRoute } from "next";

/** Web-app metadata (name, colors, icon) — no offline mode promised. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Deep Pick — daily games",
    short_name: "Deep Pick",
    description: "Daily browser games. Rarity: one correct answer each, less obvious answers score more.",
    start_url: "/rarity",
    display: "standalone",
    background_color: "#070a12",
    theme_color: "#0b1020",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
