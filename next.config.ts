import type { NextConfig } from "next";

// The deploy workflow sets BASE_PATH to "/<repo-name>" for GitHub Pages (empty for a custom domain or local dev).
const basePath = process.env.BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true, // GitHub Pages serves /team/3/ as /team/3/index.html
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
