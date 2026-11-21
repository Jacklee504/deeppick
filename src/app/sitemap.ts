import type { MetadataRoute } from "next";

/** Share/result views are possession-of-link and noindex — excluded. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.APP_URL ?? "http://localhost:3030";
  const now = new Date();
  return [
    { url: `${base}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${base}/rarity/expedition`, changeFrequency: "monthly", priority: 0.9 },
    { url: `${base}/rarity`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${base}/rarity/hunt`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/rarity/duel`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/rarity/practice`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/rarity/archive`, lastModified: now, changeFrequency: "daily", priority: 0.7 },
    { url: `${base}/rarity/collection`, lastModified: now, changeFrequency: "weekly", priority: 0.5 },
    { url: `${base}/rarity/how-to-play`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${base}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
  ];
}
