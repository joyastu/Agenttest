import { copyTemplate, listForUser, publicAgent } from "@/lib/agents";
import { requireUser } from "@/lib/session";

export async function GET() {
  const session = await requireUser();
  if (session instanceof Response) return session;
  try {
    const { agents, templates } = await listForUser(session.userId);
    return Response.json({
      agents: agents.map(publicAgent),
      templates: templates.map(publicAgent),
    });
  } catch (error) {
    console.error("[agents] list failed", error instanceof Error ? error.name : "error");
    return Response.json({ error: "Could not load agents." }, { status: 500 });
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
  const templateId = (body as { templateId?: unknown }).templateId;
  if (typeof templateId !== "string" || !/^[a-z0-9]{8,40}$/i.test(templateId)) {
    return Response.json({ error: "templateId is required." }, { status: 400 });
  }
  try {
    const agent = await copyTemplate(session.userId, templateId);
    return Response.json({ agent: publicAgent(agent) });
  } catch (error) {
    const message = error instanceof Error && error.message === "Unknown template." ? error.message : "Could not copy that template.";
    const status = message === "Unknown template." ? 404 : 500;
    return Response.json({ error: message }, { status });
  }
}
