export type ToolProvider = "tavily" | "apialt" | "apify" | "linkedin-native" | "composio" | "core";

export type ToolSpec = {
  id: string;
  description: string;
  provider: ToolProvider;
  sideEffect: "read" | "write";
  irreversible: boolean;
  external: boolean;
  costPerCallUsd: number;
  requiresConnection: string | null;
  requiresEntities?: string[];
  entityTypes?: string[];
};

function envUsd(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

const DATA_CALL_USD = 0.004;

export const toolCatalog: ToolSpec[] = [
  {
    id: "web_search",
    description: "Search the web and return a few sourced snippets.",
    provider: "tavily",
    sideEffect: "read",
    irreversible: false,
    external: false,
    costPerCallUsd: envUsd("SEARCH_COST_USD", 0.008),
    requiresConnection: null,
  },
  {
    id: "fetch_page",
    description: "Read the text of a public web page.",
    provider: "tavily",
    sideEffect: "read",
    irreversible: false,
    external: false,
    costPerCallUsd: envUsd("FETCH_COST_USD", 0.0016),
    requiresConnection: null,
  },
  {
    id: "get_current_time",
    description: "Read the current time in a timezone.",
    provider: "core",
    sideEffect: "read",
    irreversible: false,
    external: false,
    costPerCallUsd: 0,
    requiresConnection: null,
  },
  {
    id: "connect_app",
    description: "Return a connect link for an app that is not connected.",
    provider: "core",
    sideEffect: "read",
    irreversible: false,
    external: false,
    costPerCallUsd: 0,
    requiresConnection: null,
  },
  {
    id: "memory_read",
    description: "Read this agent's saved memory for one kind. Optional subject is an entity key such as linkedin_org:101235386.",
    provider: "core",
    sideEffect: "read",
    irreversible: false,
    external: false,
    costPerCallUsd: 0,
    requiresConnection: null,
  },
  {
    id: "memory_write",
    description: "Save memory for this agent and user. Optional subject is an entity key. The same kind and subject is replaced.",
    provider: "core",
    sideEffect: "write",
    irreversible: false,
    external: false,
    costPerCallUsd: 0,
    requiresConnection: null,
  },
  {
    id: "outputs_recent",
    description: "List this agent's recent outputs.",
    provider: "core",
    sideEffect: "read",
    irreversible: false,
    external: false,
    costPerCallUsd: 0,
    requiresConnection: null,
  },
  {
    id: "output_save",
    description: "Save an output for this agent.",
    provider: "core",
    sideEffect: "write",
    irreversible: false,
    external: false,
    costPerCallUsd: 0,
    requiresConnection: null,
  },
  {
    id: "output_update_metrics",
    description: "Merge metrics onto a saved output.",
    provider: "core",
    sideEffect: "write",
    irreversible: false,
    external: false,
    costPerCallUsd: 0,
    requiresConnection: null,
  },
  {
    id: "li_post_search",
    description: "Search public posts.",
    provider: "apify",
    sideEffect: "read",
    irreversible: false,
    external: false,
    costPerCallUsd: DATA_CALL_USD,
    requiresConnection: null,
  },
  {
    id: "li_profile",
    description: "Read a public profile.",
    provider: "apialt",
    sideEffect: "read",
    irreversible: false,
    external: false,
    costPerCallUsd: DATA_CALL_USD,
    requiresConnection: null,
  },
  {
    id: "li_profile_posts",
    description: "Read recent posts from a public profile.",
    provider: "apify",
    sideEffect: "read",
    irreversible: false,
    external: false,
    costPerCallUsd: DATA_CALL_USD,
    requiresConnection: null,
  },
  {
    id: "li_company_posts",
    description: "Read recent posts from a company page.",
    provider: "apialt",
    sideEffect: "read",
    irreversible: false,
    external: false,
    costPerCallUsd: DATA_CALL_USD,
    requiresConnection: null,
  },
  {
    id: "li_post",
    description: "Read one public post.",
    provider: "apialt",
    sideEffect: "read",
    irreversible: false,
    external: false,
    costPerCallUsd: DATA_CALL_USD,
    requiresConnection: null,
  },
  {
    id: "data_catalog_search",
    description: "Find read methods in the data catalog.",
    provider: "core",
    sideEffect: "read",
    irreversible: false,
    external: false,
    costPerCallUsd: 0,
    requiresConnection: null,
  },
  {
    id: "data_run",
    description: "Run one allowed read method and store the result.",
    provider: "apialt",
    sideEffect: "read",
    irreversible: false,
    external: false,
    costPerCallUsd: 0,
    requiresConnection: null,
  },
  {
    id: "li_post_comments",
    description: "Read comments on a public post.",
    provider: "apialt",
    sideEffect: "read",
    irreversible: false,
    external: false,
    costPerCallUsd: DATA_CALL_USD,
    requiresConnection: null,
  },
  {
    id: "linkedin_get_profile",
    description: "Read the connected member profile.",
    provider: "linkedin-native",
    sideEffect: "read",
    irreversible: false,
    external: false,
    costPerCallUsd: 0,
    requiresConnection: "LINKEDIN",
  },
  {
    id: "linkedin_list_my_organizations",
    description: "List organizations the connected member can post as.",
    provider: "linkedin-native",
    sideEffect: "read",
    irreversible: false,
    external: false,
    costPerCallUsd: 0,
    requiresConnection: "LINKEDIN",
  },
  {
    id: "linkedin_create_member_post",
    description: "Publish a post as the connected member.",
    provider: "linkedin-native",
    sideEffect: "write",
    irreversible: true,
    external: true,
    costPerCallUsd: 0,
    requiresConnection: "LINKEDIN",
  },
  {
    id: "linkedin_create_organization_post",
    description: "Publish a post as an organization.",
    provider: "linkedin-native",
    sideEffect: "write",
    irreversible: true,
    external: true,
    costPerCallUsd: 0,
    requiresConnection: "LINKEDIN",
  },
  {
    id: "linkedin_delete_post",
    description: "Delete a post.",
    provider: "linkedin-native",
    sideEffect: "write",
    irreversible: true,
    external: true,
    costPerCallUsd: 0,
    requiresConnection: "LINKEDIN",
  },
  {
    id: "linkedin_upload_image",
    description: "Upload an image for a post.",
    provider: "linkedin-native",
    sideEffect: "write",
    irreversible: false,
    external: true,
    costPerCallUsd: 0,
    requiresConnection: "LINKEDIN",
  },
  {
    id: "result_query",
    description: "Read selected fields from a stored tool result.",
    provider: "core",
    sideEffect: "read",
    irreversible: false,
    external: false,
    costPerCallUsd: 0,
    requiresConnection: null,
  },
  {
    id: "result_get",
    description: "Read one complete item from a stored tool result.",
    provider: "core",
    sideEffect: "read",
    irreversible: false,
    external: false,
    costPerCallUsd: 0,
    requiresConnection: null,
  },
  {
    id: "result_search",
    description: "Search the text of a stored tool result.",
    provider: "core",
    sideEffect: "read",
    irreversible: false,
    external: false,
    costPerCallUsd: 0,
    requiresConnection: null,
  },
  {
    id: "GMAIL_SEND_EMAIL",
    description: "Send an email from the connected account.",
    provider: "composio",
    sideEffect: "write",
    irreversible: true,
    external: true,
    costPerCallUsd: 0,
    requiresConnection: "GMAIL",
  },
  {
    id: "GMAIL_CREATE_EMAIL_DRAFT",
    description: "Create an email draft.",
    provider: "composio",
    sideEffect: "write",
    irreversible: false,
    external: true,
    costPerCallUsd: 0,
    requiresConnection: "GMAIL",
  },
];

for (const spec of toolCatalog) {
  if (spec.requiresConnection === "LINKEDIN" || spec.id.startsWith("li_") || spec.id.startsWith("linkedin_")) {
    spec.entityTypes = ["linkedin_member", "linkedin_org"];
  }
}
const orgPost = toolCatalog.find((spec) => spec.id === "linkedin_create_organization_post");
if (orgPost) orgPost.requiresEntities = ["linkedin_org"];

const byId = new Map(toolCatalog.map((spec) => [spec.id, spec]));

export function entityTypesFor(ids: string[]): string[] {
  const types = new Set<string>();
  for (const id of ids) {
    for (const type of toolSpec(id)?.entityTypes ?? []) types.add(type);
  }
  return [...types];
}

export function toolSpec(id: string): ToolSpec | undefined {
  return byId.get(id);
}

export function isWriteTool(id: string): boolean {
  return toolSpec(id)?.sideEffect === "write";
}

export function needsApproval(id: string): boolean {
  const spec = toolSpec(id);
  return spec?.sideEffect === "write" && spec.external === true;
}

export function costOf(id: string): number {
  return toolSpec(id)?.costPerCallUsd ?? 0;
}

const MEMORY_IDS = ["memory_read", "memory_write", "outputs_recent", "output_save", "output_update_metrics"];

export function isMemoryTool(id: string): boolean {
  return MEMORY_IDS.includes(id);
}
