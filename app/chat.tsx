"use client";

import { UserButton, useUser } from "@clerk/nextjs";
import Link from "next/link";
import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import { ArrowUp, Bot, ChevronDown, PanelLeft, Search, SquarePen } from "lucide-react";
import { ChatMarkdown } from "@/components/chat-markdown";
import { Button } from "@/components/ui/button";
import AIConnect from "@/components/kokonutui/ai-connect";
import ParticleButton from "@/components/kokonutui/particle-button";
import { platformMark } from "@/components/kokonutui/platform-picker";
import AIToolCalls, {
  type ToolCallItem,
  type ToolCallState,
} from "@/components/kokonutui/ai-tool-calls";
import { SavedPanel, type LiveSave, type SavedMemoryView, type SavedOutputView } from "@/components/saved-panel";
import type { ListedModel } from "@/lib/models";
type Role = "user" | "assistant";

type ToolCall = {
  id: string;
  name: string;
  args: Record<string, unknown>;
  state: ToolCallState;
  detail?: string;
  result?: string;
  error?: string;
};

const TOOL_LABELS: Record<string, { running: string; done: string }> = {
  web_search: { running: "Searching the web", done: "Searched the web" },
  fetch_page: { running: "Reading", done: "Read" },
  get_current_time: { running: "Checking the time", done: "Checked the time" },
};

type TodoStatus = "pending" | "in_progress" | "completed";
type ResearchStatus = "done" | "partial" | "failed";

type TodoItem = {
  content: string;
  status: TodoStatus;
};

type Plan = {
  goal: string;
  doneWhen: string;
  todos: TodoItem[];
};

type SubagentRun = {
  id: string;
  name: string;
  task: string;
  tools: ToolCall[];
  status: ResearchStatus | "";
};

type TurnStats = {
  calls: number;
  searches: number;
  subagents: number;
  tokens: number;
  orchestratorCost: number | null;
  subagentCost: number | null;
  searchCost: number;
  dataCost?: number;
  imageCost?: number;
};

type ApprovalAction = {
  name: string;
  args: Record<string, unknown>;
  author?: string;
};

type ConnectCard = {
  app: string;
  url: string;
};

type Decision =
  | { type: "approve" }
  | { type: "reject"; message: string }
  | { type: "edit"; editedAction: { name: string; args: Record<string, unknown> } };

type ChatMessage = {
  id: string;
  role: Role;
  content: string;
  tools: ToolCall[];
  subagents: SubagentRun[];
  plan: Plan | null;
  usage: TurnStats | null;
  connects: ConnectCard[];
  approval: ApprovalAction[] | null;
};

type ListedAgent = {
  id: string;
  name: string;
  description: string;
  instructions: string;
  model: string;
  allowedTools: string[];
  isTemplate: boolean;
};

const TOOL_TITLES: Record<string, string> = {
  web_search: "Web search",
  fetch_page: "Read pages",
  get_current_time: "Current time",
  linkedin_get_profile: "Profile",
  linkedin_list_my_organizations: "Organizations",
  linkedin_create_member_post: "Member post",
  linkedin_create_organization_post: "Page post",
  linkedin_delete_post: "Delete post",
  linkedin_upload_image: "Upload image",
};

function PromptDrawer({
  agent,
  modelName,
  onClose,
}: {
  agent: ListedAgent;
  modelName: string;
  onClose: () => void;
}) {
  return (
    <aside id="system-prompt" className="prompt-drawer" aria-label="System prompt">
      <div className="prompt-drawer-head">
        <div className="prompt-head">
          <p className="prompt-kicker">System prompt</p>
          <h2>{agent.name}</h2>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={onClose}>
          Close
        </Button>
      </div>
      <p className="prompt-description">{agent.description}</p>
      <p className="prompt-meta">Model: {modelName}</p>
      {(agent.allowedTools ?? []).length > 0 ? (
        <ul className="tool-pills">
          {(agent.allowedTools ?? []).map((tool) => (
            <li key={tool}>{TOOL_TITLES[tool] ?? tool}</li>
          ))}
        </ul>
      ) : null}
      <pre className="prompt-body">{agent.instructions || "This agent has no instructions."}</pre>
    </aside>
  );
}

type Thread = {
  id: string;
  title: string;
  agentId: string;
  messages: ChatMessage[];
  loaded: boolean;
};

type StreamEvent = {
  type?: string;
  text?: string;
  name?: string;
  args?: Record<string, unknown>;
  id?: string;
  phase?: string;
  detail?: string;
  result?: string;
  error?: string;
  task?: string;
  status?: string;
  goal?: string;
  doneWhen?: string;
  todos?: TodoItem[];
  subagentId?: string;
  calls?: number;
  searches?: number;
  subagents?: number;
  tokens?: number;
  orchestratorCost?: number | null;
  subagentCost?: number | null;
  searchCost?: number;
  dataCost?: number;
  imageCost?: number;
  app?: string;
  url?: string;
  toolkit?: string;
  actions?: ApprovalAction[];
};

const ACTION_LABELS: Record<string, string> = {
  GMAIL_SEND_EMAIL: "Send email",
  GMAIL_CREATE_EMAIL_DRAFT: "Create email draft",
  linkedin_create_member_post: "Post to LinkedIn",
  linkedin_create_organization_post: "Post to a LinkedIn page",
  linkedin_delete_post: "Delete LinkedIn post",
  memory_write: "Save memory",
  output_save: "Save output",
  output_update_metrics: "Update metrics",
};

function exactContent(args: Record<string, unknown>): string {
  const lines = Object.entries(args).map(([key, value]) => {
    const text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
    return `${key}: ${text ?? ""}`;
  });
  return lines.length > 0 ? lines.join("\n\n") : "(no content)";
}

function ApprovalCard({
  actions,
  disabled,
  onDecide,
}: {
  actions: ApprovalAction[];
  disabled: boolean;
  onDecide: (decisions: Decision[]) => void;
}) {
  const [editing, setEditing] = useState<number | null>(null);
  const [drafts, setDrafts] = useState(() => actions.map((action) => JSON.stringify(action.args, null, 2)));
  const [chosen, setChosen] = useState<(Decision | null)[]>(() => actions.map(() => null));
  const [problem, setProblem] = useState("");

  function choose(index: number, decision: Decision) {
    if (actions.length === 1) {
      onDecide([decision]);
      return;
    }
    const next = chosen.slice();
    next[index] = decision;
    setChosen(next);
    if (next.every((item) => item !== null)) onDecide(next as Decision[]);
  }

  function submitEdit(index: number) {
    let args: unknown;
    try {
      args = JSON.parse(drafts[index] ?? "");
    } catch {
      setProblem("The edit has to be valid JSON.");
      return;
    }
    if (!args || typeof args !== "object" || Array.isArray(args)) {
      setProblem("The edit has to be a JSON object.");
      return;
    }
    setProblem("");
    setEditing(null);
    choose(index, {
      type: "edit",
      editedAction: { name: actions[index].name, args: args as Record<string, unknown> },
    });
  }

  return (
    <section className="action-card">
      <p className="goal-label">Approval</p>
      {actions.map((action, index) => (
        <div key={`${action.name}-${index}`} className="approval-item">
          <p className="done-when">{ACTION_LABELS[action.name] ?? action.name}</p>
          {action.author ? <p className="goal-label">Author: {action.author}</p> : null}
          <pre className="exact">{exactContent(action.args)}</pre>
          {editing === index ? (
            <div>
              <textarea
                className="edit-box"
                value={drafts[index] ?? ""}
                onChange={(event) =>
                  setDrafts((current) => current.map((item, itemIndex) => (itemIndex === index ? event.target.value : item)))
                }
                aria-label={`Edit ${action.name}`}
              />
              <div className="action-row">
                <button type="button" className="text-button" disabled={disabled} onClick={() => submitEdit(index)}>
                  Save edit
                </button>
                <button type="button" className="text-button" disabled={disabled} onClick={() => setEditing(null)}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="action-row">
              <button
                type="button"
                className="text-button"
                disabled={disabled || chosen[index]?.type === "approve"}
                onClick={() => choose(index, { type: "approve" })}
              >
                Approve
              </button>
              <button type="button" className="text-button" disabled={disabled} onClick={() => setEditing(index)}>
                Edit
              </button>
              <button
                type="button"
                className="text-button"
                disabled={disabled || chosen[index]?.type === "reject"}
                onClick={() => choose(index, { type: "reject", message: "The user rejected this action." })}
              >
                Reject
              </button>
            </div>
          )}
        </div>
      ))}
      {problem ? (
        <p className="error" role="alert">
          {problem}
        </p>
      ) : null}
    </section>
  );
}

function formatMoney(value: number): string {
  const [whole, fraction = ""] = (Math.round(value * 1e6) / 1e6).toFixed(6).split(".");
  const trimmed = fraction.replace(/0+$/, "");
  return trimmed.length > 0 ? `${whole}.${trimmed}` : whole;
}

function formatTurn(usage: TurnStats): string {
  const calls = `${usage.calls} ${usage.calls === 1 ? "call" : "calls"}`;
  const searches = `${usage.searches} ${usage.searches === 1 ? "search" : "searches"}`;
  const subagents = `${usage.subagents} ${usage.subagents === 1 ? "subagent" : "subagents"}`;
  const tokens = usage.tokens.toLocaleString("en-US");
  const tokenLabel = usage.tokens === 1 ? "token" : "tokens";
  const orchestrator = usage.orchestratorCost === null ? "unavailable" : `$${formatMoney(usage.orchestratorCost)}`;
  const subagent = usage.subagentCost === null ? "unavailable" : `$${formatMoney(usage.subagentCost)}`;
  const search = `$${formatMoney(usage.searchCost)}`;
  const data = `$${formatMoney(usage.dataCost ?? 0)}`;
  const image = `$${formatMoney(usage.imageCost ?? 0)}`;
  return `${calls} · ${searches} · ${subagents} · ${tokens} ${tokenLabel} · ${orchestrator} orchestrator + ${subagent} subagents + ${search} search + ${data} data + ${image} image`;
}

function researcherGoal(task: string): string {
  const labeled = task.match(/^GOAL:[ \t]*(.*)$/im);
  if (labeled?.[1]?.trim()) return labeled[1].trim();
  const first = task.split("\n").find((line) => line.trim());
  return first?.trim() || task;
}

function todoLabel(status: TodoStatus): string {
  if (status === "in_progress") return "in progress";
  if (status === "completed") return "done";
  return "pending";
}

function isResearchStatus(value: string | undefined): value is ResearchStatus {
  return value === "done" || value === "partial" || value === "failed";
}

function toToolItems(tools: ToolCall[]): ToolCallItem[] {
  return tools.map((tool) => ({
    id: tool.id,
    tool: tool.name,
    ...TOOL_LABELS[tool.name],
    detail: tool.detail,
    result: tool.result,
    error: tool.error,
    state: tool.state,
  }));
}

function formatPrice(value: number | null): string {
  if (value === null) return "n/a";
  return `$${value.toFixed(2)}`;
}

function flatten(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function clip(text: string, max: number): string {
  const flat = flatten(text);
  if (flat.length <= max) return flat;
  return `${flat.slice(0, max).trimEnd()}…`;
}

const EMPTY_MESSAGES: ChatMessage[] = [];
const NARROW_SCREEN = "(max-width: 759px)";

function messageBody(message: ChatMessage): string {
  const card =
    message.role === "assistant" &&
    message.plan !== null &&
    (message.plan.goal !== "" || message.plan.doneWhen !== "" || message.plan.todos.length > 0);
  if (!card) return message.content;
  return message.content
    .split("\n")
    .filter((line) => !/^\s*(?:\*\*|__)?(?:Goal|Done when):/i.test(line))
    .join("\n")
    .trim();
}

function textArg(args: Record<string, unknown>, key: string): string {
  const value = args[key];
  return typeof value === "string" ? value : "";
}

function liveSaves(messages: ChatMessage[]): LiveSave[] {
  const saves: LiveSave[] = [];
  for (const message of messages) {
    if (message.role !== "assistant") continue;
    const tools = [...message.tools, ...message.subagents.flatMap((agent) => agent.tools)];
    for (const tool of tools) {
      if (tool.name !== "memory_write" && tool.name !== "output_save") continue;
      const content = textArg(tool.args, "content").trim();
      if (!content) continue;
      const output = tool.name === "output_save";
      saves.push({
        id: tool.id,
        kind: output ? textArg(tool.args, "type") || "output" : textArg(tool.args, "kind") || "memory",
        subject: output ? null : textArg(tool.args, "subject") || null,
        content,
        pending: tool.state === "input-streaming" || tool.state === "input-available",
        output,
      });
    }
  }
  return saves;
}

function threadPreview(thread: Thread): string {
  const last = [...thread.messages].reverse().find((message) => messageBody(message).trim());
  if (!last) return thread.title;
  return clip(messageBody(last), 72);
}

function messageFromStored(row: { id: string; role: "user" | "assistant"; content: string; toolEvents: unknown }): ChatMessage {
  const events =
    row.toolEvents && typeof row.toolEvents === "object" && !Array.isArray(row.toolEvents)
      ? (row.toolEvents as Partial<ChatMessage>)
      : {};
  return {
    id: row.id,
    role: row.role,
    content: row.content,
    tools: Array.isArray(events.tools) ? events.tools : [],
    subagents: Array.isArray(events.subagents) ? events.subagents : [],
    plan: events.plan ?? null,
    usage: events.usage ?? null,
    connects: Array.isArray(events.connects) ? events.connects : [],
    approval: Array.isArray(events.approval) && events.approval.length > 0 ? events.approval : null,
  };
}

export function Chat() {
  const [threads, setThreads] = useState<Thread[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [models, setModels] = useState<ListedModel[]>([]);
  const [modelId, setModelId] = useState("");
  const [modelQuery, setModelQuery] = useState("");
  const [chatQuery, setChatQuery] = useState("");
  const [listOpen, setListOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarReady, setSidebarReady] = useState(false);
  const [modelsReady, setModelsReady] = useState(false);
  const [sendingThreadId, setSendingThreadId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [agents, setAgents] = useState<ListedAgent[]>([]);
  const [templates, setTemplates] = useState<ListedAgent[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState("");
  const [promptOpen, setPromptOpen] = useState(false);
  const [playbookOpen, setPlaybookOpen] = useState(false);
  const [memories, setMemories] = useState<SavedMemoryView[]>([]);
  const [outputs, setOutputs] = useState<SavedOutputView[]>([]);
  const [savesLoading, setSavesLoading] = useState(false);
  const [savesError, setSavesError] = useState("");
  const [saveTick, setSaveTick] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const modelRef = useRef<HTMLDivElement>(null);
  const filterRef = useRef<HTMLInputElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  const activeThread = threads.find((thread) => thread.id === activeId) ?? null;
  const messages = activeThread?.messages ?? EMPTY_MESSAGES
  const sending = sendingThreadId !== null;
  const { isLoaded, isSignedIn, user } = useUser();
  const signedInId = user?.id ?? "";
  const seenUser = useRef<string | null>(null);
  const approvalPending = messages.some((message) => message.approval !== null && message.approval.length > 0);

  useEffect(() => {
    setSidebarOpen(!window.matchMedia(NARROW_SCREEN).matches);
    setSidebarReady(true);
  }, []);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    if (seenUser.current && seenUser.current !== signedInId) {
      setThreads([]);
      setActiveId(null);
      setError("");
    }
    seenUser.current = signedInId;
  }, [isLoaded, isSignedIn, signedInId]);

  useEffect(() => {
    if (!signedInId) return;
    let cancelled = false;
    fetch("/api/chats")
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as {
          chats?: Array<{ id: string; agentId: string; title: string }>;
          error?: string;
        } | null;
        if (!response.ok) throw new Error(data?.error ?? "Could not load chats.");
        return data?.chats ?? [];
      })
      .then((chats) => {
        if (cancelled) return;
        setThreads(
          chats.map((chat) => ({
            id: chat.id,
            title: chat.title,
            agentId: chat.agentId,
            messages: [],
            loaded: false,
          })),
        );
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load chats.");
      });
    return () => {
      cancelled = true;
    };
  }, [signedInId]);

  useEffect(() => {
    if (!signedInId) return;
    let cancelled = false;
    fetch("/api/agents")
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as {
          agents?: ListedAgent[];
          templates?: ListedAgent[];
          error?: string;
        } | null;
        if (!response.ok) throw new Error(data?.error ?? "Could not load agents.");
        return data;
      })
      .then((data) => {
        if (cancelled || !data) return;
        const nextAgents = data.agents ?? [];
        setAgents(nextAgents);
        setTemplates(data.templates ?? []);
        setSelectedAgentId((current) =>
          current && nextAgents.some((agent) => agent.id === current) ? current : (nextAgents[0]?.id ?? ""),
        );
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load agents.");
      });
    return () => {
      cancelled = true;
    };
  }, [signedInId]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/models")
      .then(async (response) => {
        if (!response.ok) {
          const data = (await response.json().catch(() => null)) as { error?: string } | null;
          throw new Error(data?.error ?? "Could not load models.");
        }
        return (await response.json()) as {
          models: ListedModel[];
          defaultModelId: string | null;
        };
      })
      .then((catalog) => {
        if (cancelled) return;
        setModels(catalog.models);
        setModelId(catalog.defaultModelId ?? "");
        setModelsReady(true);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Could not load models.");
        setModelsReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !selectedAgentId) {
      setMemories([]);
      setOutputs([]);
      return;
    }
    const agentId = selectedAgentId;
    let cancelled = false;
    setSavesError("");
    setSavesLoading(true);
    fetch(`/api/agents/${agentId}/memory`)
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
          memories?: SavedMemoryView[];
          outputs?: SavedOutputView[];
        } | null;
        if (!response.ok) throw new Error(data?.error ?? "Could not load the playbook.");
        return data;
      })
      .then((data) => {
        if (cancelled || !data) return;
        setMemories(Array.isArray(data.memories) ? data.memories : []);
        setOutputs(Array.isArray(data.outputs) ? data.outputs : []);
      })
      .catch((err: unknown) => {
        if (!cancelled) setSavesError(err instanceof Error ? err.message : "Could not load the playbook.");
      })
      .finally(() => {
        if (!cancelled) setSavesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, selectedAgentId, saveTick]);

  useEffect(() => {
    if (!listOpen) return;
    filterRef.current?.focus();
    function onPointer(event: PointerEvent) {
      if (!modelRef.current?.contains(event.target as Node)) setListOpen(false);
    }
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") setListOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [listOpen]);

  function patchThread(
    threadId: string,
    updater: (current: ChatMessage[]) => ChatMessage[],
  ) {
    setThreads((current) =>
      current.map((thread) =>
        thread.id === threadId ? { ...thread, messages: updater(thread.messages) } : thread,
      ),
    );
  }

  function resizeComposer(element: HTMLTextAreaElement) {
    element.style.height = "0px";
    element.style.height = `${Math.min(element.scrollHeight, 160)}px`;
  }

  function startNew() {
    setActiveId(null);
    setError("");
    setInput("");
    if (composerRef.current) composerRef.current.style.height = "auto";
    if (window.matchMedia(NARROW_SCREEN).matches) setSidebarOpen(false);
  }

  async function openThread(threadId: string) {
    setActiveId(threadId);
    const thread = threads.find((item) => item.id === threadId);
    if (thread) setSelectedAgentId(thread.agentId);
    setError("");
    if (window.matchMedia(NARROW_SCREEN).matches) setSidebarOpen(false);
    if (!thread || thread.loaded) return;
    try {
      const response = await fetch(`/api/chats/${threadId}`);
      const data = (await response.json().catch(() => null)) as {
        chat?: { title: string; agentId: string };
        messages?: Array<{ id: string; role: "user" | "assistant"; content: string; toolEvents: unknown }>;
        error?: string;
      } | null;
      if (response.status === 404) {
        setThreads((current) => current.filter((item) => item.id !== threadId));
        setActiveId((current) => (current === threadId ? null : current));
        return;
      }
      if (!response.ok || !data?.chat) throw new Error(data?.error ?? "Could not open that chat.");
      setThreads((current) =>
        current.map((item) =>
          item.id === threadId
            ? {
                ...item,
                title: data.chat?.title ?? item.title,
                agentId: data.chat?.agentId ?? item.agentId,
                messages: (data.messages ?? []).map(messageFromStored),
                loaded: true,
              }
            : item,
        ),
      );
      if (data.chat?.agentId) setSelectedAgentId(data.chat.agentId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open that chat.");
    }
  }

  async function removeChat(threadId: string) {
    setError("");
    const response = await fetch(`/api/chats/${threadId}`, { method: "DELETE" });
    if (!response.ok && response.status !== 404) {
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error ?? "Could not delete that chat.");
      return;
    }
    setThreads((current) => current.filter((item) => item.id !== threadId));
    if (activeId === threadId) setActiveId(null);
  }

  function chooseAgent(agentId: string) {
    setSelectedAgentId(agentId);
    if (activeThread && activeThread.agentId !== agentId) setActiveId(null);
  }

  async function useTemplate(templateId: string) {
    setError("");
    const response = await fetch("/api/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ templateId }),
    });
    const data = (await response.json().catch(() => null)) as { agent?: ListedAgent; error?: string } | null;
    if (!response.ok || !data?.agent) throw new Error(data?.error ?? "Could not copy that template.");
    const copied = data.agent;
    setAgents((current) => (current.some((agent) => agent.id === copied.id) ? current : [...current, copied]));
    setSelectedAgentId(copied.id);
    setActiveId(null);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const text = input.trim();
    if (!text || sending || approvalPending) return;
    if (activeThread && !activeThread.loaded) return;
    if (!selectedAgentId) {
      setError("Choose an agent first.");
      return;
    }
    const threadAgentId = selectedAgentId;
    let threadId = activeId ?? "";
    const isNew = activeId === null;
    if (isNew) {
      try {
        const created = await fetch("/api/chats", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ agentId: threadAgentId }),
        });
        const data = (await created.json().catch(() => null)) as { chat?: { id: string }; error?: string } | null;
        if (!created.ok || !data?.chat) throw new Error(data?.error ?? "Could not start a chat.");
        threadId = data.chat.id;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not start a chat.");
        return;
      }
    }

    const history = messages
      .filter((message) => message.content.length > 0)
      .map((message) => ({ role: message.role, content: message.content }));
    history.push({ role: "user", content: text });

    const userMessageId = crypto.randomUUID();
    const assistantId = crypto.randomUUID();
    const userMessage: ChatMessage = {
      id: userMessageId,
      role: "user",
      content: text,
      tools: [],
      subagents: [],
      plan: null,
      usage: null,
      connects: [],
      approval: null,
    };
    const assistantMessage: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      tools: [],
      subagents: [],
      plan: null,
      usage: null,
      connects: [],
      approval: null,
    };

    setInput("");
    setError("");
    setSendingThreadId(threadId);
    if (composerRef.current) composerRef.current.style.height = "auto";
    if (isNew) setActiveId(threadId);

    setThreads((current) => {
      if (isNew) {
        return [
          {
            id: threadId,
            title: flatten(text).slice(0, 60).trimEnd() || "New chat",
            agentId: threadAgentId,
            messages: [userMessage, assistantMessage],
            loaded: true,
          },
          ...current,
        ];
      }
      const next = current.map((thread) =>
        thread.id === threadId
          ? { ...thread, loaded: true, messages: [...thread.messages, userMessage, assistantMessage] }
          : thread,
      );
      const index = next.findIndex((thread) => thread.id === threadId);
      if (index > 0) {
        const [thread] = next.splice(index, 1);
        next.unshift(thread);
      }
      return next;
    });

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history, model: modelId, chatId: threadId, agentId: threadAgentId }),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(data?.error ?? `Request failed (${response.status}).`);
      }

      if (!response.body) {
        throw new Error("The server returned an empty response.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      const applyEvents = (lines: string[]) => {
        const events: StreamEvent[] = [];
        for (const line of lines) {
          if (!line.trim()) continue;
          events.push(JSON.parse(line) as StreamEvent);
        }
        if (events.length === 0) return;

        patchThread(threadId, (current) =>
          current.map((message) => {
            if (message.id !== assistantId) return message;
            let content = message.content;
            const tools = [...message.tools];
            const subagents = message.subagents.map((agent) => ({
              ...agent,
              tools: [...agent.tools],
            }));
            let plan = message.plan;
            let usage = message.usage;
            let connects = message.connects;
            let approval = message.approval;
            for (const streamEvent of events) {
              if (streamEvent.type === "text" && streamEvent.text) {
                content += streamEvent.text;
              } else if (streamEvent.type === "goal") {
                plan = {
                  goal: streamEvent.goal ?? plan?.goal ?? "",
                  doneWhen: streamEvent.doneWhen ?? plan?.doneWhen ?? "",
                  todos: plan?.todos ?? [],
                };
              } else if (streamEvent.type === "todos" && streamEvent.todos) {
                plan = {
                  goal: plan?.goal ?? "",
                  doneWhen: plan?.doneWhen ?? "",
                  todos: streamEvent.todos,
                };
              } else if (streamEvent.type === "subagent" && streamEvent.id && (streamEvent.name || streamEvent.status)) {
                const existing = subagents.find((agent) => agent.id === streamEvent.id);
                const status = isResearchStatus(streamEvent.status) ? streamEvent.status : existing?.status ?? "";
                if (existing) {
                  if (streamEvent.name) existing.name = streamEvent.name;
                  existing.task = streamEvent.task ?? existing.task;
                  existing.status = status;
                } else {
                  subagents.push({
                    id: streamEvent.id,
                    name: streamEvent.name ?? "researcher",
                    task: streamEvent.task ?? "",
                    tools: [],
                    status,
                  });
                }
              } else if (streamEvent.type === "tool" && streamEvent.name) {
                if (
                  (streamEvent.name === "memory_write" || streamEvent.name === "output_save") &&
                  streamEvent.phase !== "start"
                ) {
                  setPlaybookOpen(true);
                }
                const id = streamEvent.id || streamEvent.name;
                const state: ToolCallState =
                  streamEvent.phase === "start"
                    ? "input-available"
                    : streamEvent.error
                      ? "output-error"
                      : "output-available";
                const tool: ToolCall = {
                  id,
                  name: streamEvent.name,
                  args: streamEvent.args ?? {},
                  state,
                  detail: streamEvent.detail,
                  result: streamEvent.result,
                  error: streamEvent.error,
                };
                let list = tools;
                if (streamEvent.subagentId) {
                  const subagentId = streamEvent.subagentId;
                  let parent = subagents.find((agent) => agent.id === subagentId);
                  if (!parent) {
                    parent = {
                      id: subagentId,
                      name: "researcher",
                      task: "",
                      tools: [],
                      status: "",
                    };
                    subagents.push(parent);
                  }
                  list = parent.tools;
                }
                const index = list.findIndex((item) => item.id === id);
                if (index === -1) {
                  list.push(tool);
                } else {
                  const previous = list[index];
                  list[index] = {
                    ...previous,
                    ...tool,
                    detail: tool.detail ?? previous.detail,
                    result: tool.result ?? previous.result,
                    error: tool.error ?? previous.error,
                  };
                }
              } else if (
                streamEvent.type === "usage" &&
                typeof streamEvent.calls === "number" &&
                typeof streamEvent.tokens === "number"
              ) {
                usage = {
                  calls: streamEvent.calls,
                  searches: typeof streamEvent.searches === "number" ? streamEvent.searches : 0,
                  subagents: typeof streamEvent.subagents === "number" ? streamEvent.subagents : 0,
                  tokens: streamEvent.tokens,
                  orchestratorCost: typeof streamEvent.orchestratorCost === "number" ? streamEvent.orchestratorCost : null,
                  subagentCost: typeof streamEvent.subagentCost === "number" ? streamEvent.subagentCost : null,
                  searchCost: typeof streamEvent.searchCost === "number" ? streamEvent.searchCost : 0,
                  dataCost: typeof streamEvent.dataCost === "number" ? streamEvent.dataCost : 0,
                  imageCost: typeof streamEvent.imageCost === "number" ? streamEvent.imageCost : 0,
                };
              } else if (streamEvent.type === "connect" && streamEvent.app && streamEvent.url) {
                const card = { app: streamEvent.app, url: streamEvent.url };
                if (!connects.some((item) => item.url === card.url)) connects = [...connects, card];
              } else if (streamEvent.type === "approval" && streamEvent.actions && streamEvent.actions.length > 0) {
                approval = streamEvent.actions;
              }
            }
            return { ...message, content, tools, subagents, plan, usage, connects, approval };
          }),
        );
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        applyEvents(lines);
      }
      if (buffer.trim()) applyEvents([buffer]);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong.";
      setError(message);
      patchThread(threadId, (current) =>
        current.filter(
          (item) =>
            item.id !== assistantId ||
            item.content.length > 0 ||
            item.tools.length > 0 ||
            item.subagents.length > 0 ||
            item.plan !== null ||
            item.connects.length > 0 ||
            (item.approval !== null && item.approval.length > 0),
        ),
      );
    } finally {
      setSendingThreadId(null);
      setSaveTick((tick) => tick + 1);
    }
  }

  async function decide(threadId: string, assistantId: string, decisions: Decision[]) {
    const agentId = threads.find((thread) => thread.id === threadId)?.agentId;
    if (sending || !agentId) return;
    setSendingThreadId(threadId);
    setError("");
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatId: threadId, model: modelId, agentId, approval: { decisions } }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? `Request failed (${response.status}).`);
      }
      if (!response.body) throw new Error("The server returned an empty response.");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let sawApproval = false;
      const applyEvents = (lines: string[]) => {
        const events: StreamEvent[] = [];
        for (const line of lines) {
          if (!line.trim()) continue;
          const streamEvent = JSON.parse(line) as StreamEvent;
          if (streamEvent.type === "approval") sawApproval = true;
          events.push(streamEvent);
        }
        if (events.length === 0) return;
        patchThread(threadId, (current) =>
          current.map((message) => {
            if (message.id !== assistantId) return message;
            let content = message.content;
            const tools = [...message.tools];
            let connects = message.connects;
            let approval = message.approval;
            let usage = message.usage;
            for (const streamEvent of events) {
              if (streamEvent.type === "text" && streamEvent.text) content += streamEvent.text;
              else if (streamEvent.type === "connect" && streamEvent.app && streamEvent.url) {
                const card = { app: streamEvent.app, url: streamEvent.url };
                if (!connects.some((item) => item.url === card.url)) connects = [...connects, card];
              } else if (streamEvent.type === "approval" && streamEvent.actions) {
                approval = streamEvent.actions;
              } else if (streamEvent.type === "tool" && streamEvent.name) {
                if (
                  (streamEvent.name === "memory_write" || streamEvent.name === "output_save") &&
                  streamEvent.phase !== "start"
                ) {
                  setPlaybookOpen(true);
                }
                const id = streamEvent.id || streamEvent.name;
                const state: ToolCallState =
                  streamEvent.phase === "start" ? "input-available" : streamEvent.error ? "output-error" : "output-available";
                const tool: ToolCall = {
                  id,
                  name: streamEvent.name,
                  args: streamEvent.args ?? {},
                  state,
                  detail: streamEvent.detail,
                  result: streamEvent.result,
                  error: streamEvent.error,
                };
                const index = tools.findIndex((item) => item.id === id);
                if (index === -1) tools.push(tool);
                else tools[index] = { ...tools[index], ...tool };
              } else if (streamEvent.type === "usage" && typeof streamEvent.calls === "number" && typeof streamEvent.tokens === "number") {
                usage = {
                  calls: streamEvent.calls,
                  searches: typeof streamEvent.searches === "number" ? streamEvent.searches : 0,
                  subagents: typeof streamEvent.subagents === "number" ? streamEvent.subagents : 0,
                  tokens: streamEvent.tokens,
                  orchestratorCost: typeof streamEvent.orchestratorCost === "number" ? streamEvent.orchestratorCost : null,
                  subagentCost: typeof streamEvent.subagentCost === "number" ? streamEvent.subagentCost : null,
                  searchCost: typeof streamEvent.searchCost === "number" ? streamEvent.searchCost : 0,
                  dataCost: typeof streamEvent.dataCost === "number" ? streamEvent.dataCost : 0,
                  imageCost: typeof streamEvent.imageCost === "number" ? streamEvent.imageCost : 0,
                };
              }
            }
            return { ...message, content, tools, connects, approval, usage };
          }),
        );
      };
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        applyEvents(lines);
      }
      if (buffer.trim()) applyEvents([buffer]);
      if (!sawApproval) {
        patchThread(threadId, (current) =>
          current.map((message) => (message.id === assistantId ? { ...message, approval: null } : message)),
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSendingThreadId(null);
      setSaveTick((tick) => tick + 1);
    }
  }

  function onComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  const needle = modelQuery.trim().toLowerCase();
  const chatNeedle = chatQuery.trim().toLowerCase();
  const selectedAgent = agents.find((agent) => agent.id === selectedAgentId) ?? null;
  const selectedModel = models.find((model) => model.id === (selectedAgent?.model ?? modelId));
  const visibleModels = models.filter((model) => {
    if (!needle) return true;
    return (
      model.name.toLowerCase().includes(needle) ||
      model.id.toLowerCase().includes(needle)
    );
  });
  const visibleThreads = threads.filter((thread) => {
    if (!chatNeedle) return true;
    return (
      thread.title.toLowerCase().includes(chatNeedle) ||
      threadPreview(thread).toLowerCase().includes(chatNeedle)
    );
  });

  return (
    <div className={sidebarReady ? "shell ready" : "shell"}>
      <aside
        className={sidebarOpen ? "sidebar open" : "sidebar"}
        aria-hidden={sidebarOpen ? undefined : true}
        inert={sidebarOpen ? undefined : true}
      >
        <div className="sidebar-inner">
          <div className="sidebar-head">
            <button type="button" className="nav-item" onClick={startNew}>
              <SquarePen size={16} strokeWidth={1.5} aria-hidden="true" />
              New chat
            </button>
          </div>
          <div className="agent-block">
            <p className="agent-label">Agents</p>
            {agents.length === 0 ? (
              <p className="sidebar-empty">No agents yet</p>
            ) : (
              agents.map((agent) => (
                <button
                  key={agent.id}
                  type="button"
                  className={agent.id === selectedAgentId ? "conversation active" : "conversation"}
                  onClick={() => chooseAgent(agent.id)}
                >
                  <span className="conversation-title">{agent.name}</span>
                </button>
              ))
            )}
            <p className="agent-label">Templates</p>
            {templates.map((template) => {
              const owned = agents.find((agent) => agent.name === template.name);
              return (
                <div key={template.id} className="agent-row">
                  <span className="conversation-title">{template.name}</span>
                  {owned ? (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      className="shrink-0"
                      onClick={() => chooseAgent(owned.id)}
                    >
                      Open
                    </Button>
                  ) : (
                    <ParticleButton
                      type="button"
                      size="xs"
                      variant="outline"
                      className="shrink-0"
                      pendingLabel="Adding"
                      successLabel="Added"
                      errorLabel="Failed"
                      onClick={() => useTemplate(template.id)}
                      onError={(err) =>
                        setError(err instanceof Error ? err.message : "Could not copy that template.")
                      }
                    >
                      Use
                    </ParticleButton>
                  )}
                </div>
              );
            })}
          </div>
          <label className="sidebar-search">
            <Search size={16} strokeWidth={1.5} aria-hidden="true" />
            <input
              value={chatQuery}
              onChange={(event) => setChatQuery(event.target.value)}
              placeholder="Search chats"
              aria-label="Search chats"
            />
          </label>
          <nav className="sidebar-list" aria-label="Recent chats">
            {visibleThreads.length === 0 ? (
              <p className="sidebar-empty">{chatNeedle ? "No chats match." : "No chats yet"}</p>
            ) : (
              [...agents.map((agent) => ({ id: agent.id, name: agent.name })), { id: "", name: "Chats" }]
                .map((agent) => {
                const rows = visibleThreads.filter((thread) =>
                  agent.id ? thread.agentId === agent.id : !agents.some((item) => item.id === thread.agentId),
                );
                if (rows.length === 0) return null;
                return (
                  <div key={agent.id || "other"}>
                    <p className="agent-label">{agent.name}</p>
                    {rows.map((thread) => {
                      const preview = threadPreview(thread);
                      return (
                        <div key={thread.id} className="chat-row">
                          <button
                            type="button"
                            className={thread.id === activeId ? "conversation active" : "conversation"}
                            aria-current={thread.id === activeId ? "true" : undefined}
                            onClick={() => openThread(thread.id)}
                          >
                            <span className="conversation-title">{thread.title}</span>
                            {preview === thread.title ? null : (
                              <span className="conversation-preview">{preview}</span>
                            )}
                          </button>
                          <button
                            type="button"
                            className="chat-delete"
                            aria-label={`Delete ${thread.title}`}
                            onClick={() => removeChat(thread.id)}
                          >
                            Delete
                          </button>
                        </div>
                      );
                    })}
                  </div>
                );
              })
            )}
          </nav>
          <footer className="sidebar-foot">
            <nav className="sidebar-actions" aria-label="Account">
              <Link href="/connections" className="sidebar-link">
                Connections
              </Link>
              <Link href="/costs" className="sidebar-link">
                Costs
              </Link>
            </nav>
            <div className="sidebar-user">
              <UserButton />
            </div>
          </footer>
        </div>
      </aside>
      {sidebarOpen ? (
        <button type="button" className="scrim" aria-label="Close sidebar" onClick={() => setSidebarOpen(false)} />
      ) : null}

      <div className="stage">
        <header className="topbar">
          <button
            type="button"
            className="icon-button"
            aria-label={sidebarOpen ? "Hide sidebar" : "Show sidebar"}
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen((open) => !open)}
          >
            <PanelLeft size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
          <div className="model-anchor" ref={modelRef}>
            <button
              type="button"
              className="model-trigger"
              aria-haspopup="listbox"
              aria-expanded={listOpen}
              disabled={!modelsReady || Boolean(selectedAgent)}
              title={selectedAgent ? "This agent uses its saved model." : undefined}
              onClick={() => setListOpen((open) => !open)}
            >
              <span>
                {selectedAgent
                  ? (selectedModel?.name ?? selectedAgent.model)
                  : !modelsReady
                    ? "Loading models"
                    : (selectedModel?.name ?? "Choose a model")}
              </span>
              <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
            {listOpen ? (
              <div className="model-panel">
                <input
                  ref={filterRef}
                  className="model-filter"
                  value={modelQuery}
                  onChange={(event) => setModelQuery(event.target.value)}
                  placeholder="Filter by name or id"
                  aria-label="Filter models"
                />
                <div className="model-options" role="listbox" aria-label="Models">
                  {visibleModels.length === 0 ? (
                    <p className="model-empty">{modelsReady ? "No models match." : "Loading models…"}</p>
                  ) : (
                    visibleModels.map((model) => (
                      <button
                        key={model.id}
                        type="button"
                        role="option"
                        aria-selected={model.id === modelId}
                        className={model.id === modelId ? "model-option selected" : "model-option"}
                        onClick={() => {
                          setModelId(model.id);
                          setListOpen(false);
                        }}
                      >
                        <span className="model-copy">
                          <strong>{model.name}</strong>
                          <small>{model.id}</small>
                        </span>
                        <span className="model-price">
                          {formatPrice(model.promptPricePerM)} in · {formatPrice(model.completionPricePerM)} out
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            ) : null}
          </div>
          {selectedAgent ? (
            <span className="agent-chip" title={selectedAgent.name}>
              {selectedAgent.name}
            </span>
          ) : null}
          {selectedAgent ? (
            <div className="prompt-toggle header-actions">
              <Button
                type="button"
                size="sm"
                variant={playbookOpen ? "secondary" : "outline"}
                aria-expanded={playbookOpen}
                aria-controls="playbook"
                onClick={() => {
                  setPlaybookOpen((open) => !open);
                  setPromptOpen(false);
                }}
              >
                {playbookOpen ? "Hide playbook" : "Playbook"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={promptOpen ? "secondary" : "outline"}
                aria-expanded={promptOpen}
                aria-controls="system-prompt"
                onClick={() => {
                  setPromptOpen((open) => !open);
                  setPlaybookOpen(false);
                }}
              >
                {promptOpen ? "Hide prompt" : "System prompt"}
              </Button>
            </div>
          ) : null}
        </header>

        <div className="work">
        <div className="chat-pane">
        <div className="thread" ref={listRef}>
          <div className={messages.length === 0 ? "column thread-column is-empty" : "column thread-column"}>
            {messages.length === 0 ? (
              <div className="welcome">
                <h1>{selectedAgent ? selectedAgent.name : "What should we look into?"}</h1>
                <p>
                  {selectedAgent
                    ? selectedAgent.description
                    : "Pick an agent in the sidebar."}
                </p>
              </div>
            ) : (
              messages.map((message) => {
                const pending =
                  sendingThreadId === activeThread?.id &&
                  message.id === messages.at(-1)?.id &&
                  message.role === "assistant" &&
                  !message.content &&
                  message.tools.length === 0 &&
                  message.subagents.length === 0 &&
                  message.plan === null &&
                  message.connects.length === 0 &&
                  (message.approval === null || message.approval.length === 0);

                if (message.role === "user") {
                  return (
                    <div key={message.id} className="message user">
                      <p className="message-text">{message.content}</p>
                    </div>
                  );
                }

                const body = messageBody(message);
                return (
                  <div key={message.id} className="message assistant">
                    <span className="avatar" aria-hidden="true" />
                    <div className="message-body">
                      {message.plan && (message.plan.goal || message.plan.doneWhen || message.plan.todos.length > 0) ? (
                        <section className="goal-card">
                          <p className="goal-label">Goal</p>
                          {message.plan.goal ? <p className="message-text">{message.plan.goal}</p> : null}
                          {message.plan.doneWhen ? <p className="done-when">Done when: {message.plan.doneWhen}</p> : null}
                          {message.plan.todos.length > 0 ? (
                            <ul className="todo-list">
                              {message.plan.todos.map((todo, index) => (
                                <li key={`${todo.content}-${index}`} className={`todo todo-${todo.status}`}>
                                  <span className="todo-status">{todoLabel(todo.status)}</span>
                                  {todo.content}
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </section>
                      ) : null}
                      {message.subagents.map((agent) => (
                        <div key={agent.id} className="subagent">
                          <p className="subagent-line">
                            <Bot size={16} strokeWidth={1.5} aria-hidden="true" />
                            <span className="subagent-goal">
                              {agent.name}: {researcherGoal(agent.task)}
                            </span>
                            {agent.status ? <span className={`badge ${agent.status}`}>{agent.status}</span> : null}
                          </p>
                          {agent.task ? (
                            <details className="brief">
                              <summary>details</summary>
                              <p>{agent.task}</p>
                            </details>
                          ) : null}
                          {agent.tools.length > 0 ? <AIToolCalls calls={toToolItems(agent.tools)} /> : null}
                        </div>
                      ))}
                      {message.tools.length > 0 ? (
                        <AIToolCalls
                          answer={body ? <ChatMarkdown text={body} /> : undefined}
                          calls={toToolItems(message.tools)}
                        />
                      ) : body ? (
                        <ChatMarkdown text={body} />
                      ) : null}
                      {message.connects.map((card) => {
                        const gmail = card.app === "Gmail";
                        return (
                          <AIConnect
                            agent="Chat"
                            app={card.app}
                            appColor={gmail ? "#EA4335" : "#0A66C2"}
                            appLogo={platformMark(gmail ? "gmail" : "linkedin", "size-[18px]")}
                            key={card.url}
                            onConnect={async () => {
                              window.location.assign(card.url);
                              await new Promise(() => undefined);
                            }}
                            reason={gmail ? "to send mail or save a draft" : "to publish a post or read your profile"}
                            scopes={
                              gmail
                                ? [{ label: "Send email" }, { label: "Create a draft" }]
                                : [{ label: "Create a post" }, { label: "Read your profile" }]
                            }
                            status="needs-access"
                          />
                        );
                      })}
                      {message.approval && message.approval.length > 0 && activeThread ? (
                        <ApprovalCard
                          actions={message.approval}
                          disabled={sending}
                          onDecide={(decisions) => decide(activeThread.id, message.id, decisions)}
                        />
                      ) : null}
                      {message.usage ? <p className="turn-line">{formatTurn(message.usage)}</p> : null}
                      {pending ? <p className="pending">…</p> : null}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="composer-dock">
          <div className="column">
            {error ? <p className="error" role="alert">{error}</p> : null}
            <form className="composer" onSubmit={onSubmit}>
              <textarea
                ref={composerRef}
                value={input}
                rows={1}
                onChange={(event) => {
                  setInput(event.target.value);
                  resizeComposer(event.target);
                }}
                onKeyDown={onComposerKeyDown}
                placeholder="Message"
                aria-label="Message"
                autoFocus
              />
              <button type="submit" className="send" disabled={sending || approvalPending || !modelId || input.trim().length === 0 || (activeThread !== null && !activeThread.loaded)} aria-label={sending ? "Sending" : "Send"}>
                <ArrowUp size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
        </div>
        {selectedAgent && playbookOpen ? (
          <SavedPanel
            memories={memories}
            outputs={outputs}
            live={liveSaves(messages)}
            loading={savesLoading}
            error={savesError}
            onClose={() => setPlaybookOpen(false)}
          />
        ) : null}
        {selectedAgent && promptOpen ? (
          <PromptDrawer
            agent={selectedAgent}
            modelName={selectedModel?.name ?? selectedAgent.model}
            onClose={() => setPromptOpen(false)}
          />
        ) : null}
        </div>
      </div>
    </div>
  );
}
