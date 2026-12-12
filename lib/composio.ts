import { Composio } from "@composio/core";
import { linkedInAuthorizeUrl, signLinkedInState } from "@/lib/linkedin-oauth";
import { LangchainProvider } from "@composio/langchain";
import type { StructuredToolInterface } from "@langchain/core/tools";
import { tool } from "langchain";
import { toolInputSchemas } from "@/lib/tools/schemas";

type Action = { slug: string; approval: boolean };

type Toolkit = {
  slug: string;
  label: string;
  tools: Action[];
};

const NATIVE: Record<string, { slug: string; label: string }> = {
  LINKEDIN: { slug: "LINKEDIN", label: "LinkedIn" },
};

const KNOWN: Record<string, Toolkit> = {
  GMAIL: {
    slug: "GMAIL",
    label: "Gmail",
    tools: [
      { slug: "GMAIL_SEND_EMAIL", approval: true },
      { slug: "GMAIL_CREATE_EMAIL_DRAFT", approval: true },
    ],
  },
};

export type ConnectionRow = {
  toolkit: string;
  label: string;
  connected: boolean;
};

export type LoadedTools = {
  userId: string;
  extraTools: StructuredToolInterface[];
  actionTools: string[];
  connected: string[];
  missing: string[];
};

const authConfigIds = new Map<string, string>();
let client: Composio<LangchainProvider> | undefined;
let clientKey = "";

export function supportedToolkits(): Toolkit[] {
  const names = requestedNames();
  const unknown = names.filter((name) => !(name in KNOWN) && !(name in NATIVE));
  if (unknown.length > 0) {
    console.warn(`[connections] ignoring unsupported toolkits: ${unknown.join(", ")}`);
  }
  return names.filter((name) => name in KNOWN).map((name) => KNOWN[name]);
}

function requestedNames(): string[] {
  const raw = process.env.SUPPORTED_TOOLKITS?.trim();
  return raw
    ? raw.split(",").map((item) => item.trim().toUpperCase()).filter(Boolean)
    : ["LINKEDIN", "GMAIL"];
}

export function toolkitLabel(slug: string): string {
  const key = slug.toUpperCase();
  return KNOWN[key]?.label ?? NATIVE[key]?.label ?? slug;
}

export function composioErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : "";
  if (raw.startsWith("COMPOSIO_API_KEY")) return raw;
  if (/invalid api key|apikey_invalidapikey|code":801/i.test(raw)) {
    return "Composio rejected COMPOSIO_API_KEY. Copy the project key again from Settings, then Project Settings, then API Keys, and restart the server.";
  }
  if (raw.length > 0 && raw.length <= 180 && !/ak_|uak_|oak_|api[_ ]?key/i.test(raw)) return raw;
  return "Could not reach Composio.";
}

function readApiKey(): string {
  const apiKey = process.env.COMPOSIO_API_KEY?.trim().replace(/^["']|["']$/g, "") ?? "";
  if (!apiKey) throw new Error("COMPOSIO_API_KEY is empty. Add the project key from the Composio dashboard.");
  if (!/^ak_[A-Za-z0-9_-]{20}$/.test(apiKey)) {
    throw new Error(
      `COMPOSIO_API_KEY is ${apiKey.length} characters. A project key is ak_ plus 20 characters. Copy it again from Settings, then Project Settings, then API Keys.`,
    );
  }
  return apiKey;
}

function requireClient(): Composio<LangchainProvider> {
  const apiKey = readApiKey();
  if (!client || clientKey !== apiKey) {
    client = new Composio({ apiKey, provider: new LangchainProvider() });
    clientKey = apiKey;
  }
  return client;
}

function matchToolkit(input: string): Toolkit | undefined {
  const key = input.trim().toUpperCase();
  if (key in KNOWN) return KNOWN[key];
  return supportedToolkits().find((item) => item.label.toUpperCase() === key);
}

function nativeToolkit(input: string): { slug: string; label: string } | undefined {
  const key = input.trim().toUpperCase();
  const native = NATIVE[key];
  if (!native) return undefined;
  return requestedNames().includes(native.slug) ? native : undefined;
}

async function managedAuthConfigId(composio: Composio<LangchainProvider>, toolkit: Toolkit): Promise<string> {
  const slug = toolkit.slug.toLowerCase();
  const cached = authConfigIds.get(slug);
  if (cached) return cached;
  const listed = await composio.authConfigs.list({ toolkit: slug, isComposioManaged: true });
  const found = listed.items.find((item) => item.toolkit.slug.toLowerCase() === slug);
  if (found) {
    authConfigIds.set(slug, found.id);
    return found.id;
  }
  const created = await composio.authConfigs.create(slug, {
    type: "use_composio_managed_auth",
    name: `${toolkit.label} managed`,
  });
  authConfigIds.set(slug, created.id);
  return created.id;
}

export async function connectUrl(userId: string, toolkitSlug: string, callbackUrl: string): Promise<string> {
  const native = nativeToolkit(toolkitSlug);
  if (native?.slug === "LINKEDIN") return linkedInAuthorizeUrl(signLinkedInState(userId));
  const toolkit = matchToolkit(toolkitSlug);
  if (!toolkit || !supportedToolkits().some((item) => item.slug === toolkit.slug)) {
    throw new Error("That app is not supported.");
  }
  const composio = requireClient();
  const authConfigId = await managedAuthConfigId(composio, toolkit);
  const request = await composio.connectedAccounts.link(userId, authConfigId, { callbackUrl });
  if (!request.redirectUrl) throw new Error("Composio did not return a connect link.");
  return request.redirectUrl;
}

export async function listConnections(userId: string): Promise<ConnectionRow[]> {
  const supported = supportedToolkits();
  if (supported.length === 0) return [];
  const composio = requireClient();
  const accounts = await composio.connectedAccounts.list({
    userIds: [userId],
    statuses: ["ACTIVE"],
    toolkitSlugs: supported.map((item) => item.slug.toLowerCase()),
  });
  const active = new Set(accounts.items.map((item) => item.toolkit.slug.toLowerCase()));
  return supported.map((item) => ({
    toolkit: item.slug,
    label: item.label,
    connected: active.has(item.slug.toLowerCase()),
  }));
}

export async function disconnectToolkit(userId: string, toolkitSlug: string): Promise<void> {
  const toolkit = matchToolkit(toolkitSlug);
  if (!toolkit) throw new Error("That app is not supported.");
  const composio = requireClient();
  const accounts = await composio.connectedAccounts.list({
    userIds: [userId],
    toolkitSlugs: [toolkit.slug.toLowerCase()],
  });
  const owned = accounts.items.filter((item) => item.toolkit.slug.toLowerCase() === toolkit.slug.toLowerCase());
  if (owned.length === 0) return;
  for (const account of owned) {
    await composio.connectedAccounts.delete(account.id);
  }
}

export function createConnectAppTool(userId: string, callbackUrl: string) {
  const apps = [
    ...requestedNames().filter((name) => name in NATIVE).map((name) => NATIVE[name]),
    ...supportedToolkits(),
  ];
  const slugs = apps.map((item) => item.slug).join(", ");
  return tool(
    async ({ toolkit }) => {
      const native = nativeToolkit(toolkit);
      const match = native ?? matchToolkit(toolkit);
      if (!match) return `Unknown app. Supported toolkits: ${slugs || "none"}.`;
      if (!native && !process.env.COMPOSIO_API_KEY?.trim()) {
        return "Composio is not configured. Add COMPOSIO_API_KEY to .env.";
      }
      try {
        const url = await connectUrl(userId, match.slug, callbackUrl);
        return JSON.stringify({ connect: true, toolkit: match.slug, app: match.label, url });
      } catch (error) {
        return composioErrorMessage(error);
      }
    },
    {
      name: "connect_app",
      description: `Show a Connect button for an app this user has not connected. Pass the toolkit slug (${slugs}). Call this instead of an action tool when the app is disconnected or the account is expired. Do not invent a link.`,
      schema: toolInputSchemas.connect_app,
    },
  );
}

export function toolsUnavailable(userId: string, callbackUrl: string): LoadedTools {
  return {
    userId,
    extraTools: [createConnectAppTool(userId, callbackUrl)],
    actionTools: [],
    connected: [],
    missing: supportedToolkits().map((item) => item.label),
  };
}

export async function loadTools(userId: string, callbackUrl: string): Promise<LoadedTools> {
  const supported = supportedToolkits();
  const connect = createConnectAppTool(userId, callbackUrl);
  if (!process.env.COMPOSIO_API_KEY?.trim()) {
    return {
      userId,
      extraTools: [connect],
      actionTools: [],
      connected: [],
      missing: supported.map((item) => item.label),
    };
  }

  const rows = await listConnections(userId);
  const connected = rows.filter((row) => row.connected);
  const missing = rows.filter((row) => !row.connected);
  const slugs: string[] = [];
  const actionTools: string[] = [];
  for (const row of connected) {
    const toolkit = KNOWN[row.toolkit];
    if (!toolkit) continue;
    for (const action of toolkit.tools) {
      slugs.push(action.slug);
      if (action.approval) actionTools.push(action.slug);
    }
  }

  let composioTools: StructuredToolInterface[] = [];
  if (slugs.length > 0) {
    const wrapped = await requireClient().tools.get(userId, { tools: slugs });
    composioTools = [...wrapped];
  }

  return {
    userId,
    extraTools: [...composioTools, connect],
    actionTools,
    connected: connected.map((row) => row.label),
    missing: missing.map((row) => row.label),
  };
}
