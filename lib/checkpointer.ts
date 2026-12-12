import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import { timePhase } from "@/lib/phases";

const TIMED = new Set(["getTuple", "put", "putWrites", "list", "deleteThread"]);

let saver: PostgresSaver | undefined;
let opening: Promise<PostgresSaver> | undefined;

function timedSaver(inner: PostgresSaver): PostgresSaver {
  return new Proxy(inner, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value !== "function" || typeof prop !== "string" || !TIMED.has(prop)) return value;
      return (...args: unknown[]) => timePhase("checkpointer", () => value.apply(target, args));
    },
  });
}

export async function graphCheckpointer(): Promise<PostgresSaver> {
  if (saver) return saver;
  if (!opening) {
    opening = (async () => {
      const url = process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim();
      if (!url) throw new Error("DATABASE_URL is not set.");
      const created = PostgresSaver.fromConnString(url);
      await created.setup();
      saver = timedSaver(created);
      return saver;
    })().catch((error: unknown) => {
      opening = undefined;
      throw error;
    });
  }
  return opening;
}

export async function clearThread(threadId: string): Promise<boolean> {
  try {
    const checkpoint = await graphCheckpointer();
    await checkpoint.deleteThread(threadId);
    return true;
  } catch (error) {
    console.error("[chat] could not clear thread", error instanceof Error ? error.name : "error");
    return false;
  }
}
