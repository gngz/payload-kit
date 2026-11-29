import process from "node:process";

import { createMDX } from "fumadocs-mdx/next";

const withMDX = createMDX();

/**
@type {import('next').NextConfig}
*/
const config = {
  output: "export",
  reactStrictMode: true,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
  images: {
    unoptimized: true,
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "fumadocs-ui", "fumadocs-core"],
  },
};

export default withMDX(config);
