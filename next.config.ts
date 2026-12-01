import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Pin the project root so the package.json in the parent folder isn't mistaken for it.
  turbopack: { root: __dirname },
};

export default nextConfig;
