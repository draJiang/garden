import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
  webpack(config) {
    // Exclude git-pinned @quipu/ui from webpack's version-only managedPaths cache
    // so Vercel persistent .next/cache always recompiles updated @quipu/ui commits.
    config.snapshot = {
      ...config.snapshot,
      managedPaths: [/^(.+?[\\/]node_modules[\\/])(?!@quipu[\\/]ui[\\/])/],
    };
    return config;
  },
};

export default nextConfig;
