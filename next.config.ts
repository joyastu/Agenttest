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
    "@langchain/langgraph",
    "@langchain/langgraph-checkpoint",
    "@langchain/langgraph-checkpoint-postgres",
    "pg",
    "@composio/core",
    "@composio/langchain",
    "@prisma/client",
    "prisma",
  ],
};

export default nextConfig;
