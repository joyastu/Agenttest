import { getCatalog } from "@/lib/models";

export async function GET() {
  const catalog = await getCatalog();
  return Response.json(catalog);
}
