import type { MetadataRoute } from "next";

/** Web-app metadata (name, colors, icon) — no offline mode promised. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/rarity",
    name: "Deep Pick · The Descent",
    short_name: "Deep Pick",
    description: "Dig for rare answers in a new cave each day, with ranked Daily Dig and two-player Cave Duel.",
    start_url: "/",
    display: "standalone",
    background_color: "#0a1220",
    theme_color: "#0a1220",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
