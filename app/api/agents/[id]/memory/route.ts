import { getOwnedAgent } from "@/lib/agents";
import { requireUser } from "@/lib/session";
import { listAgentSaves } from "@/lib/tools/memory";

function readId(value: string): string | undefined {
  if (!/^[a-z0-9]{8,40}$/i.test(value)) return undefined;
  return value;
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await requireUser();
  if (session instanceof Response) return session;
  const id = readId((await context.params).id);
  if (!id) return Response.json({ error: "That agent was not found." }, { status: 404 });
  try {
    const agent = await getOwnedAgent(session.userId, id);
    if (!agent) return Response.json({ error: "That agent was not found." }, { status: 404 });
    const saved = await listAgentSaves(session.userId, agent.id);
    return Response.json(saved);
  } catch (error) {
    console.error("[memory] list failed", error instanceof Error ? error.name : "error");
    return Response.json({ error: "Could not load saved memory." }, { status: 500 });
  }
}
