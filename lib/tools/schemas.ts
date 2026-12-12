import { z } from "zod";

function eg(description: string, example: unknown): string {
  const shown = typeof example === "string" ? example : JSON.stringify(example);
  return `${description} Example: ${shown}.`;
}

const roles = [
  "ADMINISTRATOR",
  "CONTENT_ADMIN",
  "DIRECT_SPONSORED_CONTENT_POSTER",
  "RECRUITING_POSTER",
  "LEAD_GEN_FORMS_MANAGER",
  "ANALYST",
  "CURATOR",
] as const;

const states = ["APPROVED", "REQUESTED", "PENDING_DELETION", "REVOKED", "HISTORICAL"] as const;

const postFields = {
  mediaId: z.string().optional().describe(eg("Public http(s) image URL, or an existing urn:li image URN", "https://example.com/image.png")),
  mediaAltText: z.string().optional().describe(eg("Alt text when an image is attached", "Diagram of the workflow")),
  visibility: z.enum(["PUBLIC", "CONNECTIONS", "LOGGED_IN", "CONTAINER"]).optional().describe(eg("Who can see the post", "PUBLIC")),
  feedDistribution: z.enum(["MAIN_FEED", "NONE"]).optional().describe(eg("Where the post is distributed", "MAIN_FEED")),
  isReshareDisabledByAuthor: z.union([z.boolean(), z.enum(["true", "false"])]).optional().describe(eg("Block reshares", false)),
  contentCallToActionLabel: z
    .enum([
      "APPLY",
      "DOWNLOAD",
      "VIEW_QUOTE",
      "LEARN_MORE",
      "SIGN_UP",
      "SUBSCRIBE",
      "REGISTER",
      "JOIN",
      "ATTEND",
      "REQUEST_DEMO",
      "SEE_MORE",
      "BUY_NOW",
      "SHOP_NOW",
    ])
    .optional()
    .describe(eg("Call to action label", "LEARN_MORE")),
  contentLandingPage: z.string().optional().describe(eg("Landing page required with a call to action", "https://example.com")),
  articleSource: z.string().optional().describe(eg("Link URL. Requires articleTitle", "https://example.com/story")),
  articleTitle: z.string().optional().describe(eg("Title for a link card", "What changed")),
  articleDescription: z.string().optional().describe(eg("Description for a link card", "A short summary")),
  articleThumbnail: z.string().optional().describe(eg("urn:li:image id for the link card", "urn:li:image:123")),
};

export const toolInputSchemas = {
  web_search: z.object({
    query: z.string().describe(eg("Search query", "current Node.js LTS")),
    recency: z.enum(["news", "general"]).optional().describe(eg("news for recent news, general otherwise", "general")),
  }),
  fetch_page: z.object({
    url: z.string().describe(eg("Page URL to read", "https://example.com")),
  }),
  get_current_time: z.object({
    timezone: z.string().describe(eg("IANA timezone name", "Asia/Kolkata")),
  }),
  connect_app: z.object({
    toolkit: z.string().describe(eg("Toolkit slug", "linkedin")),
  }),
  memory_read: z.object({
    kind: z.string().min(1).describe(eg("Memory kind", "profile")),
    subject: z.string().optional().describe(eg("Entity key. Omit for memory that is not about one entity", "linkedin_org:101235386")),
  }),
  memory_write: z.object({
    kind: z.string().min(1).describe(eg("Memory kind", "profile")),
    subject: z.string().optional().describe(eg("Entity key. Omit for memory that is not about one entity", "linkedin_org:101235386")),
    content: z.string().min(1).describe(eg("Memory text", "Writes about AI agents")),
    ttlDays: z.number().int().min(0).optional().describe(eg("Days until expiry. Omit to keep it", 7)),
  }),
  outputs_recent: z.object({
    type: z.string().optional().describe(eg("Output type filter", "linkedin_post")),
    limit: z.number().int().min(1).max(20).optional().describe(eg("How many outputs, at most 20", 5)),
  }),
  output_save: z.object({
    type: z.string().min(1).describe(eg("Output type", "linkedin_post")),
    content: z.string().min(1).describe(eg("Output text", "The post that was published")),
    externalId: z.string().optional().describe(eg("Id in another system", "urn:li:share:1")),
  }),
  output_update_metrics: z.object({
    id: z.string().min(1).describe(eg("Saved output id", "cmxoutput")),
    metrics: z.record(z.string(), z.unknown()).describe(eg("Metrics to merge", { reactions: 10, comments: 2 })),
  }),
  li_post_search: z.object({
    q: z.string().min(1).describe(eg("Search query", "AI agents")),
    limit: z.number().int().min(1).max(20).optional().describe(eg("Posts to return, at most 20", 10)),
    postedLimit: z.string().optional().describe(eg("Age limit", "month")),
    sortBy: z.string().optional().describe(eg("relevance or date", "date")),
  }),
  li_profile: z.object({
    profile_id: z.string().min(1).describe(eg("Public id or profile URL", "williamhgates")),
  }),
  li_profile_posts: z.object({
    profile_id: z.string().min(1).describe(eg("Public id or profile URL", "https://www.linkedin.com/in/williamhgates/")),
    limit: z.number().int().min(1).max(10).optional().describe(eg("Posts to return, at most 10", 10)),
  }),
  li_company_posts: z.object({
    company: z.string().min(1).describe(eg("Company slug or URL", "openai")),
    limit: z.number().int().min(1).max(10).optional().describe(eg("Posts to return, at most 10", 10)),
  }),
  li_post: z.object({
    url: z.string().min(1).describe(eg("Post URL or URN", "https://www.linkedin.com/posts/example")),
  }),
  li_post_comments: z.object({
    url: z.string().min(1).describe(eg("Post URL or URN", "https://www.linkedin.com/posts/example")),
    limit: z.number().int().min(1).max(10).optional().describe(eg("Comments to return, at most 10", 10)),
  }),
  data_catalog_search: z.object({
    query: z.string().min(1).describe(eg("What to find", "linkedin posts")),
    category: z.string().optional().describe(eg("Catalog category", "linkedin")),
  }),
  data_run: z.object({
    api: z.string().min(1).describe(eg("Method id from data_catalog_search", "apify.linkedin-post-search")),
    params: z
      .record(z.string(), z.unknown())
      .optional()
      .describe(eg("Parameters matching that method schema", { searchQueries: ["AI agents"], maxPosts: 10 })),
  }),
  linkedin_get_profile: z.object({}),
  linkedin_list_my_organizations: z.object({
    role: z.enum(roles).optional().describe(eg("Organization role", "ADMINISTRATOR")),
    state: z.enum(states).optional().describe(eg("Membership state", "APPROVED")),
    count: z.number().int().min(1).max(50).optional().describe(eg("Page size, at most 50", 10)),
    start: z.number().int().min(0).optional().describe(eg("Page offset", 0)),
  }),
  linkedin_create_member_post: z.object({
    personId: z.string().optional().describe(eg("Member id. Defaults to the connected member", "abc123")),
    commentary: z.string().min(1).max(3000).describe(eg("Post text", "Shipping a small agent today")),
    ...postFields,
  }),
  linkedin_create_organization_post: z.object({
    organizationId: z.string().min(1).describe(eg("Organization id or urn:li:organization:{id}", "12345")),
    commentary: z.string().min(1).max(3000).describe(eg("Post text", "What our team shipped")),
    ...postFields,
  }),
  linkedin_delete_post: z.object({
    postUrn: z.string().min(1).describe(eg("Post URN", "urn:li:share:123")),
  }),
  linkedin_upload_image: z.object({
    ownerUrn: z.string().min(1).describe(eg("urn:li:person or urn:li:organization of the author", "urn:li:person:abc")),
    imageUrl: z.string().min(1).describe(eg("Public jpg, gif, or png URL", "https://example.com/image.png")),
    altText: z.string().optional().describe(eg("Alt text", "Product screenshot")),
  }),
  result_query: z.object({
    result_id: z.string().min(1).describe(eg("Stored result id", "cmxresult")),
    sort_by: z.string().optional().describe(eg("Field path from the receipt", "engagement.likes")),
    order: z.enum(["asc", "desc"]).optional().describe(eg("Sort direction", "desc")),
    filter: z
      .object({
        field: z.string().min(1).describe(eg("Field path", "engagement.likes")),
        op: z.enum(["eq", "neq", "gt", "gte", "lt", "lte", "contains"]).describe(eg("Comparison", "gte")),
        value: z.union([z.string(), z.number(), z.boolean()]).describe(eg("Value to compare", 10)),
      })
      .optional()
      .describe(eg("One filter", { field: "engagement.likes", op: "gte", value: 10 })),
    fields: z.array(z.string()).optional().describe(eg("Field paths to return", ["engagement.likes"])),
    full: z.boolean().optional().describe(eg("detailed output for the requested fields", true)),
    response_format: z.enum(["concise", "detailed"]).optional().describe(eg("concise cuts strings to 300 characters. detailed is capped at 8000", "concise")),
    limit: z.number().int().min(1).max(10).optional().describe(eg("Rows to return, at most 10", 5)),
  }),
  result_get: z.object({
    result_id: z.string().min(1).describe(eg("Stored result id", "cmxresult")),
    index: z.number().int().min(0).describe(eg("Item index, starting at 0", 0)),
    response_format: z.enum(["concise", "detailed"]).optional().describe(eg("concise cuts strings to 300 characters. detailed is capped at 8000", "detailed")),
  }),
  result_search: z.object({
    result_id: z.string().min(1).describe(eg("Stored result id", "cmxresult")),
    query: z.string().min(1).describe(eg("Text to find", "agents")),
    limit: z.number().int().min(1).max(5).optional().describe(eg("Chunks to return, at most 5", 3)),
  }),
  GMAIL_SEND_EMAIL: z.object({
    recipient_email: z.string().describe(eg("Recipient email", "ada@example.com")),
    subject: z.string().describe(eg("Subject", "Notes from today")),
    body: z.string().describe(eg("Email body", "Here are the notes.")),
  }),
  GMAIL_CREATE_EMAIL_DRAFT: z.object({
    recipient_email: z.string().describe(eg("Recipient email", "ada@example.com")),
    subject: z.string().describe(eg("Subject", "Draft notes")),
    body: z.string().describe(eg("Draft body", "Still editing this.")),
  }),
};

export const toolExamples: Record<keyof typeof toolInputSchemas, Record<string, unknown>> = {
  web_search: { query: "current Node.js LTS" },
  fetch_page: { url: "https://example.com" },
  get_current_time: { timezone: "Asia/Kolkata" },
  connect_app: { toolkit: "linkedin" },
  memory_read: { kind: "profile" },
  memory_write: { kind: "profile", content: "Writes about AI agents" },
  outputs_recent: { limit: 5 },
  output_save: { type: "linkedin_post", content: "The post that was published" },
  output_update_metrics: { id: "cmxoutput", metrics: { reactions: 10 } },
  li_post_search: { q: "AI agents", limit: 10 },
  li_profile: { profile_id: "williamhgates" },
  li_profile_posts: { profile_id: "https://www.linkedin.com/in/williamhgates/" },
  li_company_posts: { company: "openai" },
  li_post: { url: "https://www.linkedin.com/posts/example" },
  li_post_comments: { url: "https://www.linkedin.com/posts/example" },
  data_catalog_search: { query: "linkedin posts", category: "linkedin" },
  data_run: { api: "apify.linkedin-post-search", params: { searchQueries: ["AI agents"], maxPosts: 10 } },
  linkedin_get_profile: {},
  linkedin_list_my_organizations: { role: "ADMINISTRATOR" },
  linkedin_create_member_post: { commentary: "Shipping a small agent today" },
  linkedin_create_organization_post: { organizationId: "12345", commentary: "What our team shipped" },
  linkedin_delete_post: { postUrn: "urn:li:share:123" },
  linkedin_upload_image: { ownerUrn: "urn:li:person:abc", imageUrl: "https://example.com/image.png" },
  result_query: { result_id: "cmxresult", fields: ["engagement.likes"], full: true },
  result_get: { result_id: "cmxresult", index: 0 },
  result_search: { result_id: "cmxresult", query: "agents" },
  GMAIL_SEND_EMAIL: { recipient_email: "ada@example.com", subject: "Notes from today", body: "Here are the notes." },
  GMAIL_CREATE_EMAIL_DRAFT: { recipient_email: "ada@example.com", subject: "Draft notes", body: "Still editing this." },
};
