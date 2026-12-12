import { ClearToolUsesEdit, contextEditingMiddleware } from "langchain";
import { CONTEXT_CLEAR_AT_LEAST, CONTEXT_CLEAR_KEEP, CONTEXT_CLEAR_TRIGGER_TOKENS } from "@/lib/runtime-config";

const edit = new ClearToolUsesEdit({
  trigger: { tokens: CONTEXT_CLEAR_TRIGGER_TOKENS },
  keep: { messages: CONTEXT_CLEAR_KEEP },
  clearAtLeast: CONTEXT_CLEAR_AT_LEAST,
  clearToolInputs: false,
  excludeTools: ["submit_report", "findings_add", "write_todos", "task"],
});

export function contextClearEdit(): ClearToolUsesEdit {
  return edit;
}

export function clearResultsMiddleware() {
  return contextEditingMiddleware({
    edits: [edit],
    tokenCountMethod: "approx",
  });
}
