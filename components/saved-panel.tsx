"use client";

import { ChatMarkdown } from "@/components/chat-markdown";
import { Button } from "@/components/ui/button";

export type SavedMemoryView = {
  id: string;
  kind: string;
  subject: string | null;
  content: string;
  expiresAt: string | null;
  updatedAt: string;
  expired: boolean;
};

export type SavedOutputView = {
  id: string;
  type: string;
  content: string;
  externalId: string;
  createdAt: string;
};

export type LiveSave = {
  id: string;
  kind: string;
  subject: string | null;
  content: string;
  pending: boolean;
  output: boolean;
};

function when(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function title(kind: string): string {
  if (!kind) return "Saved";
  return kind.replace(/[_-]+/g, " ");
}

function matchesMemory(live: LiveSave, memory: SavedMemoryView): boolean {
  return memory.kind === live.kind && (memory.subject ?? "") === (live.subject ?? "") && memory.content === live.content;
}

function matchesOutput(live: LiveSave, output: SavedOutputView): boolean {
  return output.type === live.kind && output.content === live.content;
}

function Block({
  heading,
  subject,
  meta,
  content,
  pending,
}: {
  heading: string;
  subject?: string | null;
  meta?: string;
  content: string;
  pending?: boolean;
}) {
  return (
    <article className="saved-block">
      <header className="saved-block-head">
        <p className="prompt-kicker">{heading}</p>
        {pending ? <span className="badge">saving</span> : null}
      </header>
      {subject ? <p className="saved-subject">{subject}</p> : null}
      {meta ? <p className="prompt-meta">{meta}</p> : null}
      <div className="saved-copy">
        <ChatMarkdown text={content} />
      </div>
    </article>
  );
}

export function SavedPanel({
  memories,
  outputs,
  live,
  loading,
  error,
  onClose,
}: {
  memories: SavedMemoryView[];
  outputs: SavedOutputView[];
  live: LiveSave[];
  loading: boolean;
  error: string;
  onClose: () => void;
}) {
  const playbooks = memories.filter((row) => row.kind === "playbook");
  const otherMemory = memories.filter((row) => row.kind !== "playbook");
  const livePlaybooks = live.filter((row) => !row.output && row.kind === "playbook" && !playbooks.some((saved) => matchesMemory(row, saved)));
  const liveMemory = live.filter(
    (row) => !row.output && row.kind !== "playbook" && !otherMemory.some((saved) => matchesMemory(row, saved)),
  );
  const liveOutputs = live.filter((row) => row.output && !outputs.some((saved) => matchesOutput(row, saved)));
  const hasSaved = otherMemory.length > 0 || outputs.length > 0 || liveMemory.length > 0 || liveOutputs.length > 0;

  return (
    <aside id="playbook" className="saved-drawer" aria-label="Playbook">
      <div className="prompt-drawer-head">
        <div className="prompt-head">
          <p className="prompt-kicker">Saved</p>
          <h2>Playbook</h2>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={onClose}>
          Close
        </Button>
      </div>
      {error ? <p className="error">{error}</p> : null}
      <div className="saved-scroll">
        <section>
          <h3 className="saved-section">Playbook</h3>
          {livePlaybooks.map((row) => (
            <Block
              key={row.id}
              heading={title(row.kind)}
              subject={row.subject}
              content={row.content}
              pending={row.pending}
            />
          ))}
          {playbooks.map((row) => (
            <Block
              key={row.id}
              heading={title(row.kind)}
              subject={row.subject}
              meta={row.expired ? `Expired ${when(row.updatedAt)}` : `Updated ${when(row.updatedAt)}`}
              content={row.content}
            />
          ))}
          {livePlaybooks.length === 0 && playbooks.length === 0 ? (
            <p className="prompt-description">{loading ? "Loading the playbook." : "No playbook yet."}</p>
          ) : null}
        </section>
        {hasSaved ? (
          <section>
            <h3 className="saved-section">What it is saving</h3>
            {liveMemory.map((row) => (
              <Block
                key={row.id}
                heading={title(row.kind)}
                subject={row.subject}
                content={row.content}
                pending={row.pending}
              />
            ))}
            {otherMemory.map((row) => (
              <Block
                key={row.id}
                heading={title(row.kind)}
                subject={row.subject}
                meta={row.expired ? `Expired ${when(row.updatedAt)}` : `Updated ${when(row.updatedAt)}`}
                content={row.content}
              />
            ))}
            {liveOutputs.map((row) => (
              <Block key={row.id} heading={title(row.kind)} content={row.content} pending={row.pending} />
            ))}
            {outputs.map((row) => (
              <Block
                key={row.id}
                heading={title(row.type)}
                meta={[when(row.createdAt), row.externalId].filter(Boolean).join(" · ")}
                content={row.content}
              />
            ))}
          </section>
        ) : null}
      </div>
    </aside>
  );
}
