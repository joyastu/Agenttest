"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import type { ListedModel } from "@/lib/models";

type Role = "user" | "assistant";

type ToolCall = {
  name: string;
  args: Record<string, unknown>;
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
};

type ChatMessage = {
  id: string;
  role: Role;
  content: string;
  tools: ToolCall[];
  subagents: SubagentRun[];
  plan: Plan | null;
  usage: TurnStats | null;
};

type StreamEvent = {
  type?: string;
  text?: string;
  name?: string;
  args?: Record<string, unknown>;
  id?: string;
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
};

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
  return `${calls} · ${searches} · ${subagents} · ${tokens} ${tokenLabel} · ${orchestrator} orchestrator + ${subagent} subagents + ${search} search`;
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

function formatToolArgs(args: Record<string, unknown>): string {
  const body = Object.entries(args)
    .map(([key, value]) => {
      const shown = typeof value === "string" ? `'${value}'` : JSON.stringify(value);
      return `${key}: ${shown}`;
    })
    .join(", ");
  return `{ ${body} }`;
}

function formatPrice(value: number | null): string {
  if (value === null) return "n/a";
  return `$${value.toFixed(2)}`;
}

export function Chat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [models, setModels] = useState<ListedModel[]>([]);
  const [modelId, setModelId] = useState("");
  const [query, setQuery] = useState("");
  const [listOpen, setListOpen] = useState(true);
  const [modelsReady, setModelsReady] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/models")
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load models.");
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

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const text = input.trim();
    if (!text || sending || !modelId) return;

    const history = messages
      .filter((message) => message.content.length > 0)
      .map((message) => ({ role: message.role, content: message.content }));
    history.push({ role: "user", content: text });

    const userId = crypto.randomUUID();
    const assistantId = crypto.randomUUID();

    setInput("");
    setError("");
    setSending(true);
    setMessages((current) => [
      ...current,
      { id: userId, role: "user", content: text, tools: [], subagents: [], plan: null, usage: null },
      { id: assistantId, role: "assistant", content: "", tools: [], subagents: [], plan: null, usage: null },
    ]);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history, model: modelId }),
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

        setMessages((current) =>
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
            for (const event of events) {
              if (event.type === "text" && event.text) {
                content += event.text;
              } else if (event.type === "goal") {
                plan = {
                  goal: event.goal ?? plan?.goal ?? "",
                  doneWhen: event.doneWhen ?? plan?.doneWhen ?? "",
                  todos: plan?.todos ?? [],
                };
              } else if (event.type === "todos" && event.todos) {
                plan = {
                  goal: plan?.goal ?? "",
                  doneWhen: plan?.doneWhen ?? "",
                  todos: event.todos,
                };
              } else if (event.type === "subagent" && event.id && (event.name || event.status)) {
                const existing = subagents.find((agent) => agent.id === event.id);
                const status = isResearchStatus(event.status) ? event.status : existing?.status ?? "";
                if (existing) {
                  if (event.name) existing.name = event.name;
                  existing.task = event.task ?? existing.task;
                  existing.status = status;
                } else {
                  subagents.push({
                    id: event.id,
                    name: event.name ?? "researcher",
                    task: event.task ?? "",
                    tools: [],
                    status,
                  });
                }
              } else if (event.type === "tool" && event.name) {
                const tool = { name: event.name, args: event.args ?? {} };
                if (event.subagentId) {
                  let parent = subagents.find((agent) => agent.id === event.subagentId);
                  if (!parent) {
                    parent = { id: event.subagentId, name: "researcher", task: "", tools: [], status: "" };
                    subagents.push(parent);
                  }
                  parent.tools.push(tool);
                } else {
                  tools.push(tool);
                }
              } else if (
                event.type === "usage" &&
                typeof event.calls === "number" &&
                typeof event.tokens === "number"
              ) {
                usage = {
                  calls: event.calls,
                  searches: typeof event.searches === "number" ? event.searches : 0,
                  subagents: typeof event.subagents === "number" ? event.subagents : 0,
                  tokens: event.tokens,
                  orchestratorCost: typeof event.orchestratorCost === "number" ? event.orchestratorCost : null,
                  subagentCost: typeof event.subagentCost === "number" ? event.subagentCost : null,
                  searchCost: typeof event.searchCost === "number" ? event.searchCost : 0,
                };
              }
            }
            return { ...message, content, tools, subagents, plan, usage };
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
      setMessages((current) =>
        current.filter(
          (item) =>
            item.id !== assistantId ||
              item.content.length > 0 ||
              item.tools.length > 0 ||
              item.subagents.length > 0 ||
              item.plan !== null,
        ),
      );
    } finally {
      setSending(false);
    }
  }

  const needle = query.trim().toLowerCase();
  const selectedModel = models.find((model) => model.id === modelId);
  const visibleModels = models.filter((model) => {
    if (!needle) return true;
    return (
      model.name.toLowerCase().includes(needle) ||
      model.id.toLowerCase().includes(needle)
    );
  });

  return (
    <div className="chat">
      <header className="chat-header">
        <h1>Chat</h1>
      </header>

      <div className="messages" ref={listRef}>
        {messages.length === 0 ? (
          <p className="empty">Send a message to start. Refreshing the page clears the chat.</p>
        ) : (
          messages.map((message) => (
            <div key={message.id} className={`bubble ${message.role}`}>
              <span className="role">{message.role === "user" ? "You" : "Agent"}</span>
              {message.plan && (message.plan.goal || message.plan.doneWhen || message.plan.todos.length > 0) ? (
                <section className="goal-card">
                  <p className="goal-label">Goal</p>
                  {message.plan.goal ? <p>{message.plan.goal}</p> : null}
                  {message.plan.doneWhen ? <p className="done-when">Done when: {message.plan.doneWhen}</p> : null}
                  {message.plan.todos.length > 0 ? (
                    <ul className="todo-list">
                      {message.plan.todos.map((todo, index) => (
                        <li key={`${todo.content}-${index}`} className={`todo todo-${todo.status}`}>
                          <span className="todo-status">{todoLabel(todo.status)}</span> {todo.content}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </section>
              ) : null}
              {message.subagents.map((agent) => (
                <div key={agent.id} className="subagent">
                  <p className="subagent-line">
                    🤖 {agent.name}: {researcherGoal(agent.task)}
                    {agent.status ? <span className={`badge ${agent.status}`}>{agent.status}</span> : null}
                  </p>
                  {agent.task ? (
                    <details className="brief">
                      <summary>details</summary>
                      <p>{agent.task}</p>
                    </details>
                  ) : null}
                  {agent.tools.map((tool, index) => (
                    <p key={`${tool.name}-${index}`} className="tool-line subagent-tool">
                      🔧 {tool.name}({formatToolArgs(tool.args)})
                    </p>
                  ))}
                </div>
              ))}
              {message.tools.map((tool, index) => (
                <p key={`${tool.name}-${index}`} className="tool-line">
                  🔧 {tool.name}({formatToolArgs(tool.args)})
                </p>
              ))}
              {message.content ? <p>{message.content}</p> : null}
              {message.usage ? <p className="turn-line">{formatTurn(message.usage)}</p> : null}
              {!message.content && sending ? <p>…</p> : null}
            </div>
          ))
        )}
      </div>

      {error ? <p className="error">{error}</p> : null}

      <div className="model-picker">
        <label className="model-row">
          <span>Model</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onFocus={() => setListOpen(true)}
            onMouseDown={() => setListOpen(true)}
            placeholder={
              !listOpen && selectedModel
                ? selectedModel.name
                : "Filter by name or id"
            }
            aria-label="Filter models"
            disabled={sending || !modelsReady}
          />
        </label>
        {listOpen ? (
        <div className="model-list" role="listbox" aria-label="Models">
          {visibleModels.length === 0 ? (
            <p className="model-empty">
              {modelsReady ? "No models match." : "Loading models…"}
            </p>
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
                disabled={sending}
              >
                <span>
                  {model.name}
                  <small>{model.id}</small>
                </span>
                <span className="model-price">
                  {formatPrice(model.promptPricePerM)} in · {formatPrice(model.completionPricePerM)} out
                </span>
              </button>
            ))
          )}
        </div>
        ) : null}
      </div>

      <form className="composer" onSubmit={onSubmit}>
        <div className="composer-row">
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Type a message"
            aria-label="Message"
            disabled={sending}
            autoFocus
          />
          <button type="submit" disabled={sending || !modelId || input.trim().length === 0}>
            {sending ? "Sending" : "Send"}
          </button>
        </div>
      </form>
    </div>
  );
}
