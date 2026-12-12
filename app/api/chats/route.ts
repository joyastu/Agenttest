import { createChat, listChats } from "@/lib/chats";
import { requireUser } from "@/lib/session";

export async function GET() {
  const session = await requireUser();
  if (session instanceof Response) return session;
  try {
    const chats = await listChats(session.userId);
    return Response.json({ chats });
  } catch (error) {
    console.error("[chats] list failed", error instanceof Error ? error.name : "error");
    return Response.json({ error: "Could not load chats." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await requireUser();
  if (session instanceof Response) return session;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected JSON." }, { status: 400 });
  }
  const agentId = (body as { agentId?: unknown }).agentId;
  if (typeof agentId !== "string" || !/^[a-z0-9]{8,40}$/i.test(agentId)) {
    return Response.json({ error: "Choose an agent." }, { status: 400 });
  }
  try {
    const chat = await createChat(session.userId, agentId);
    if (!chat) return Response.json({ error: "That agent was not found." }, { status: 404 });
    return Response.json({ chat });
  } catch (error) {
    console.error("[chats] create failed", error instanceof Error ? error.name : "error");
    return Response.json({ error: "Could not start a chat." }, { status: 500 });
  }
}
