import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
      },
    },
  },
  serverExternalPackages: [
    "deepagents",
    "langchain",
    "@langchain/core",
    "@langchain/openai",
  ],
};

export default nextConfig;
