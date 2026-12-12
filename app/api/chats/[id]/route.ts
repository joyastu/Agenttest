import { deleteOwnedChat, getChatWithMessages } from "@/lib/chats";
import { clearThread } from "@/lib/checkpointer";
import { requireUser } from "@/lib/session";

function readId(value: string): string | undefined {
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(value)) return undefined;
  return value;
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await requireUser();
  if (session instanceof Response) return session;
  const id = readId((await context.params).id);
  if (!id) return Response.json({ error: "Chat not found." }, { status: 404 });
  try {
    const chat = await getChatWithMessages(session.userId, id);
    if (!chat) return Response.json({ error: "Chat not found." }, { status: 404 });
    return Response.json({
      chat: { id: chat.id, agentId: chat.agentId, title: chat.title, updatedAt: chat.updatedAt },
      messages: chat.messages.map((message) => ({
        id: message.id,
        role: message.role === "assistant" ? "assistant" : "user",
        content: message.content,
        toolEvents: message.toolEvents,
      })),
    });
  } catch (error) {
    console.error("[chats] read failed", error instanceof Error ? error.name : "error");
    return Response.json({ error: "Could not open that chat." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await requireUser();
  if (session instanceof Response) return session;
  const id = readId((await context.params).id);
  if (!id) return Response.json({ error: "Chat not found." }, { status: 404 });
  try {
    const deleted = await deleteOwnedChat(session.userId, id);
    if (!deleted) return Response.json({ error: "Chat not found." }, { status: 404 });
    await clearThread(id);
    return Response.json({ ok: true });
  } catch (error) {
    console.error("[chats] delete failed", error instanceof Error ? error.name : "error");
    return Response.json({ error: "Could not delete that chat." }, { status: 500 });
  }
}
