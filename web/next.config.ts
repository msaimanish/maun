import path from "node:path";
import { loadEnvConfig } from "@next/env";
import type { NextConfig } from "next";

// On Manish's Mac the settings live in .env.local at the top of the repository. On Vercel this finds nothing.
loadEnvConfig(path.join(process.cwd(), ".."), process.env.NODE_ENV === "development", console, true);

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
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
