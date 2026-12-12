import type { StructuredToolInterface } from "@langchain/core/tools";
import { tool } from "langchain";
import { remainingToolCallsNote, TOOL_BUDGET_MESSAGE } from "@/lib/agent";
import { toolInputSchemas } from "@/lib/tools/schemas";
import { NOT_ALLOWED, runReadMethod } from "@/lib/apialt/router";

function finish(config: Parameters<typeof remainingToolCallsNote>[0], text: string): string {
  if (text === TOOL_BUDGET_MESSAGE || text === NOT_ALLOWED) return text;
  return `${text}${remainingToolCallsNote(config)}`;
}

function clampLimit(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 10;
  return Math.min(20, Math.max(1, Math.floor(value)));
}

function profileUrl(value: string): string {
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.includes("linkedin.com/")) return `https://${trimmed.replace(/^\/+/, "")}`;
  return `https://www.linkedin.com/in/${trimmed.replace(/^\/+/, "")}`;
}

async function named(
  config: Parameters<typeof runReadMethod>[0],
  toolName: string,
  api: string,
  params: Record<string, unknown>,
): Promise<string> {
  try {
    return finish(config, await runReadMethod(config, toolName, api, params));
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : "ApiAlt request failed.";
    return finish(config, JSON.stringify({ success: false, error: message }));
  }
}

export function apialtResearchTools(): StructuredToolInterface[] {
  const search = tool(
    async (args, config) =>
      named(config, "li_post_search", "apify.linkedin-post-search", {
        searchQueries: [args.q],
        maxPosts: clampLimit(args.limit),
        postedLimit: args.postedLimit,
        sortBy: args.sortBy,
      }),
    {
      name: "li_post_search",
      description:
        "Search public LinkedIn posts. Returns a receipt. Check the fields list, then use result_query or result_get to read the posts.",
      schema: toolInputSchemas.li_post_search,
    },
  );

  const post = tool(
    async (args, config) => named(config, "li_post", "linkedin.post", { url: args.url }),
    {
      name: "li_post",
      description: "Read one LinkedIn post by URL. Returns a receipt. Check the fields list, then use result_get or result_query.",
      schema: toolInputSchemas.li_post,
    },
  );

  const profile = tool(
    async (args, config) => {
      try {
        const main = await runReadMethod(config, "li_profile", "linkedin.profile-main", { profile_id: args.profile_id });
        if (main === NOT_ALLOWED || main === TOOL_BUDGET_MESSAGE) return main;
        const parsed = JSON.parse(main) as { itemCount?: number; fields?: string[] };
        const empty = !parsed.fields || parsed.fields.length === 0;
        if (!empty) return finish(config, main);
        const full = await runReadMethod(config, "li_profile", "linkedin.profile", { profile_id: args.profile_id }, { reserve: false });
        return finish(config, full);
      } catch (error) {
        const message = error instanceof Error && error.message ? error.message : "ApiAlt request failed.";
        return finish(config, JSON.stringify({ success: false, error: message }));
      }
    },
    {
      name: "li_profile",
      description:
        "Read a LinkedIn profile. Returns a receipt. Check the fields list, then use result_get or result_query. Uses the lighter profile unless that result is empty.",
      schema: toolInputSchemas.li_profile,
    },
  );

  const profilePosts = tool(
    async (args, config) =>
      named(config, "li_profile_posts", "apify.linkedin-profile-posts", {
        targetUrls: [profileUrl(args.profile_id)],
        maxPosts: clampLimit(args.limit),
      }),
    {
      name: "li_profile_posts",
      description: "Recent posts by a person. Returns a receipt. Use result_query or result_get to read them.",
      schema: toolInputSchemas.li_profile_posts,
    },
  );

  const companyPosts = tool(
    async (args, config) =>
      named(config, "li_company_posts", "linkedin.company-posts", { company: args.company, limit: clampLimit(args.limit) }),
    {
      name: "li_company_posts",
      description: "Posts on a company page. company is a slug or URL. Returns a receipt. Use result_query or result_get to read them.",
      schema: toolInputSchemas.li_company_posts,
    },
  );

  const comments = tool(
    async (args, config) =>
      named(config, "li_post_comments", "linkedin.post-comments", { url: args.url, limit: clampLimit(args.limit) }),
    {
      name: "li_post_comments",
      description: "Read comments on a LinkedIn post. Returns a receipt. Use result_query or result_get to read them. Does not post a reply.",
      schema: toolInputSchemas.li_post_comments,
    },
  );

  return [search, post, profile, profilePosts, companyPosts, comments];
}
