import { getCatalog } from "@/lib/models";
import { requireUser } from "@/lib/session";

export async function GET() {
  const session = await requireUser();
  if (session instanceof Response) return session;
  const catalog = await getCatalog();
  return Response.json(catalog);
}
