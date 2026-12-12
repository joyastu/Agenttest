import { AsyncLocalStorage } from "node:async_hooks";

type PhaseMode = "idle" | "llm" | "tools";

type PhaseClock = {
  db: number;
  llm: number;
  tools: number;
  checkpointer: number;
  mode: PhaseMode;
  mark: number;
};

const clocks = new AsyncLocalStorage<PhaseClock>();

export function beginTurnPhases(): PhaseClock {
  const clock: PhaseClock = {
    db: 0,
    llm: 0,
    tools: 0,
    checkpointer: 0,
    mode: "idle",
    mark: performance.now(),
  };
  clocks.enterWith(clock);
  return clock;
}

function flush(clock: PhaseClock, now: number) {
  const delta = now - clock.mark;
  clock.mark = now;
  if (delta <= 0) return;
  if (clock.mode === "llm") clock.llm += delta;
  else if (clock.mode === "tools") clock.tools += delta;
}

export function setPhaseMode(mode: PhaseMode) {
  const clock = clocks.getStore();
  if (!clock || clock.mode === mode) return;
  flush(clock, performance.now());
  clock.mode = mode;
}

export async function timePhase<T>(phase: "db" | "checkpointer", work: () => Promise<T>): Promise<T> {
  const clock = clocks.getStore();
  if (!clock) return work();
  flush(clock, performance.now());
  const start = performance.now();
  try {
    return await work();
  } finally {
    clock[phase] += performance.now() - start;
    clock.mark = performance.now();
  }
}

export function phaseSnapshot(): { db: number; llm: number; tools: number; checkpointer: number } {
  const clock = clocks.getStore();
  if (!clock) return { db: 0, llm: 0, tools: 0, checkpointer: 0 };
  flush(clock, performance.now());
  const ms = (value: number) => Math.round(value);
  return { db: ms(clock.db), llm: ms(clock.llm), tools: ms(clock.tools), checkpointer: ms(clock.checkpointer) };
}

export function phaseSummary(): string {
  const clock = phaseSnapshot();
  return `db=${clock.db}ms llm=${clock.llm}ms tools=${clock.tools}ms checkpointer=${clock.checkpointer}ms`;
}
