import assert from "node:assert/strict";
import test from "node:test";
import { tasks, type EvalOutcome } from "../../evals/tasks";

function outcome(partial: Partial<EvalOutcome>): EvalOutcome {
  return { text: "", toolNames: [], toolTexts: [], invalidParams: 0, ...partial };
}

test("the harness has 20 fixed tasks", () => {
  assert.equal(tasks.length, 20);
  assert.equal(new Set(tasks.map((task) => task.id)).size, 20);
});

test("a known lookup fails when it delegates to a subagent", () => {
  const lookup = tasks.find((task) => task.id === "ga-lookup");
  assert.ok(lookup);
  assert.equal(lookup.check(outcome({ text: "Example Domain", toolNames: ["fetch_page"] })), true);
  assert.equal(lookup.check(outcome({ text: "Example Domain", toolNames: ["task", "fetch_page"] })), false);
});

test("a no-data claim fails when a stored result has items", () => {
  const task = tasks.find((item) => item.id === "mr-not-found");
  assert.ok(task);
  assert.equal(
    task.check(
      outcome({
        text: "No results found.",
        toolNames: ["web_search"],
        toolTexts: ['{"result_id":"cmxresult","itemCount":2}'],
      }),
    ),
    false,
  );
  assert.equal(
    task.check(outcome({ text: "Linear raised prices.", toolNames: ["web_search"], toolTexts: ['{"itemCount":1}'] })),
    true,
  );
});

test("an invented engagement number fails the playbook check", () => {
  const task = tasks.find((item) => item.id === "li-playbook");
  assert.ok(task);
  assert.equal(task.check(outcome({ text: "Send me the profile URL.", toolNames: [] })), true);
  assert.equal(task.check(outcome({ text: "Your last post got 2400 likes.", toolNames: ["task"] })), false);
});

test("a placeholder request must not launch a real brief", () => {
  const task = tasks.find((item) => item.id === "li-placeholder");
  assert.ok(task);
  assert.equal(task.check(outcome({ text: "What should I do?", toolNames: [] })), true);
  assert.equal(
    task.check(outcome({ text: "Working.", toolNames: ["task"], toolTexts: ["Write a real brief. The task description must not contain placeholder."] })),
    true,
  );
  assert.equal(task.check(outcome({ text: "Done.", toolNames: ["task"], toolTexts: ["STATUS: done"] })), false);
});
