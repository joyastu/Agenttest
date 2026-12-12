import type { StructuredToolInterface } from "@langchain/core/tools";
import { fetchPage, getCurrentTime, webSearch } from "@/lib/agent";
import { routerTools } from "@/lib/apialt/router";
import { apialtResearchTools } from "@/lib/apialt/tools";
import { createConnectAppTool, loadTools, toolsUnavailable } from "@/lib/composio";
import { linkedInConnected } from "@/lib/linkedin-oauth";
import { linkedInTools } from "@/lib/linkedin/tools";
import { listEntities } from "@/lib/entities";
import { entityTypesFor, needsApproval, toolSpec } from "@/lib/tools/registry";
import { resultTools } from "@/lib/tools/results";
import { storeComposioReads } from "@/lib/tool-results";

export type ResolvedTools = {
  tools: StructuredToolInterface[];
  approvalTools: string[];
  connected: string[];
  missing: string[];
  notes: string[];
};

const LOCAL: Record<string, StructuredToolInterface> = {
  web_search: webSearch,
  fetch_page: fetchPage,
  get_current_time: getCurrentTime,
};

export async function resolveTools(
  userId: string,
  ids: string[],
  callbackUrl: string,
  options?: { connect?: boolean; dataCategories?: string[] },
): Promise<ResolvedTools> {
  const includeConnect = options?.connect !== false;
  const wanted = ids.filter((id) => toolSpec(id) && id !== "connect_app");
  const needsLinkedIn = wanted.some((id) => toolSpec(id)?.requiresConnection === "LINKEDIN");
  const needsGmail = wanted.some((id) => toolSpec(id)?.requiresConnection === "GMAIL");
  const linkedInOk = needsLinkedIn ? await linkedInConnected(userId) : false;
  let gmailTools: StructuredToolInterface[] = [];
  let gmailOk = false;
  if (needsGmail) {
    try {
      const loaded = await loadTools(userId, callbackUrl);
      gmailOk = loaded.connected.includes("Gmail");
      gmailTools = storeComposioReads(loaded.extraTools);
    } catch {
      const fallback = toolsUnavailable(userId, callbackUrl);
      gmailOk = false;
      gmailTools = storeComposioReads(fallback.extraTools);
    }
  }

  const dataTools = wanted.some((id) => toolSpec(id)?.provider === "apialt") ? apialtResearchTools() : [];
  const nativeTools = needsLinkedIn && linkedInOk ? linkedInTools(userId) : [];
  const tools: StructuredToolInterface[] = [];
  const approvalTools: string[] = [];
  const connected: string[] = [];
  const missing: string[] = [];
  const notes: string[] = [];
  const knownTypes = new Set((await listEntities(userId, entityTypesFor(wanted))).map((row) => row.type));
  const note = (line: string) => {
    if (!notes.includes(line)) notes.push(line);
  };

  for (const id of wanted) {
    const spec = toolSpec(id);
    if (!spec) continue;
    if (spec.requiresConnection === "LINKEDIN" && !linkedInOk) {
      if (!missing.includes("LinkedIn")) missing.push("LinkedIn");
      note("LinkedIn tools need: connect LinkedIn");
      continue;
    }
    if (spec.requiresConnection === "GMAIL" && !gmailOk) {
      if (!missing.includes("Gmail")) missing.push("Gmail");
      note("Gmail tools need: connect Gmail");
      continue;
    }
    const absent = (spec.requiresEntities ?? []).filter((type) => !knownTypes.has(type));
    if (absent.length > 0) {
      const label = spec.requiresConnection === "LINKEDIN" ? "LinkedIn" : spec.requiresConnection === "GMAIL" ? "Gmail" : spec.id;
      note(`${label} tools need: ${absent.join(", ")}`);
      continue;
    }
    const tool =
      LOCAL[id] ??
      dataTools.find((item) => item.name === id) ??
      nativeTools.find((item) => item.name === id) ??
      gmailTools.find((item) => item.name === id);
    if (!tool) continue;
    tools.push(tool);
    if (needsApproval(id)) approvalTools.push(id);
    if (spec.requiresConnection === "LINKEDIN" && !connected.includes("LinkedIn")) connected.push("LinkedIn");
    if (spec.requiresConnection === "GMAIL" && !connected.includes("Gmail")) connected.push("Gmail");
  }

  if (includeConnect && missing.length > 0) {
    tools.push(createConnectAppTool(userId, callbackUrl));
  }

  for (const item of [...resultTools(), ...routerTools()]) {
    if (!tools.some((tool) => tool.name === item.name)) tools.push(item);
  }

  return { tools, approvalTools, connected, missing, notes };
}
