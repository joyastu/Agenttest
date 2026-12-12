import { composioErrorMessage, connectUrl, disconnectToolkit, listConnections, supportedToolkits, toolkitLabel } from "@/lib/composio";
import { deleteLinkedInCredential, linkedInConnected } from "@/lib/linkedin-oauth";
import { requireUser } from "@/lib/session";

function readToolkit(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return undefined;
  const toolkit = (value as { toolkit?: unknown }).toolkit;
  if (typeof toolkit !== "string") return undefined;
  const slug = toolkit.trim().toUpperCase();
  if (slug === "LINKEDIN") return slug;
  if (!supportedToolkits().some((item) => item.slug === slug)) return undefined;
  return slug;
}

function failure(error: unknown): Response {
  return Response.json({ error: composioErrorMessage(error) }, { status: 500 });
}

function gmailRows() {
  return supportedToolkits().map((item) => ({ toolkit: item.slug, label: item.label, connected: false }));
}

export async function GET() {
  const session = await requireUser();
  if (session instanceof Response) return session;
  let connections = gmailRows();
  try {
    connections = await Promise.race([
      listConnections(session.userId),
      new Promise<typeof connections>((resolve) => {
        setTimeout(() => resolve(gmailRows()), 2500);
      }),
    ]);
  } catch {
    connections = gmailRows();
  }
  const linkedIn = await linkedInConnected(session.userId);
  const withoutLinkedIn = connections.filter((row) => row.toolkit !== "LINKEDIN");
  return Response.json({
    connections: [
      { toolkit: "LINKEDIN", label: toolkitLabel("LINKEDIN"), connected: linkedIn },
      ...withoutLinkedIn,
    ],
  });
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
  const toolkit = readToolkit(body);
  if (!toolkit) return Response.json({ error: "Unknown app." }, { status: 400 });
  try {
    const url = await connectUrl(session.userId, toolkit, `${new URL(request.url).origin}/connections`);
    return Response.json({ url });
  } catch (error) {
    console.error("[connections] connect failed", error);
    return failure(error);
  }
}

export async function DELETE(request: Request) {
  const session = await requireUser();
  if (session instanceof Response) return session;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected JSON." }, { status: 400 });
  }
  const toolkit = readToolkit(body);
  if (!toolkit) return Response.json({ error: "Unknown app." }, { status: 400 });
  try {
    if (toolkit === "LINKEDIN") {
      await deleteLinkedInCredential(session.userId);
      return Response.json({ ok: true });
    }
    await disconnectToolkit(session.userId, toolkit);
    return Response.json({ ok: true });
  } catch (error) {
    console.error("[connections] disconnect failed", error);
    return failure(error);
  }
}
