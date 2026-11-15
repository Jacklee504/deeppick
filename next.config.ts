import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Never leak server-only modules or answer keys into the client bundle.
  productionBrowserSourceMaps: false,
  // Keep the database layer (pg + embedded platform binaries) server-side.
  serverExternalPackages: ["pg", "embedded-postgres"],
};

export default nextConfig;
