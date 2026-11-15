import type { MetadataRoute } from "next";

/** Share view links are access-by-possession; they are noindex and excluded
 *  here too. API routes are never crawlable. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/result/"] }],
  };
}
