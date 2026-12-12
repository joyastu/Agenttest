import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";

export async function GET() {
  const session = await requireUser();
  if (session instanceof Response) return session;
  try {
    const agents = await prisma.agent.findMany({
      where: { userId: session.userId, isTemplate: false },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true },
    });
    const grouped = await prisma.run.groupBy({
      by: ["agentId"],
      where: { userId: session.userId },
      _count: { _all: true },
      _avg: { totalCostUsd: true, llmCostUsd: true, searchCostUsd: true, dataCostUsd: true, imageCostUsd: true, durationMs: true },
      _sum: { totalCostUsd: true, llmCostUsd: true, searchCostUsd: true, dataCostUsd: true, imageCostUsd: true },
    });
    const byAgent = new Map(grouped.map((row) => [row.agentId, row]));
    return Response.json({
      agents: agents.map((agent) => {
        const row = byAgent.get(agent.id);
        return {
          id: agent.id,
          name: agent.name,
          runs: row?._count._all ?? 0,
          avgCostUsd: row?._avg.totalCostUsd ?? 0,
          avgLlmUsd: row?._avg.llmCostUsd ?? 0,
          avgSearchUsd: row?._avg.searchCostUsd ?? 0,
          avgDataUsd: row?._avg.dataCostUsd ?? 0,
          avgImageUsd: row?._avg.imageCostUsd ?? 0,
          totalCostUsd: row?._sum.totalCostUsd ?? 0,
          llmCostUsd: row?._sum.llmCostUsd ?? 0,
          searchCostUsd: row?._sum.searchCostUsd ?? 0,
          dataCostUsd: row?._sum.dataCostUsd ?? 0,
          imageCostUsd: row?._sum.imageCostUsd ?? 0,
          avgDurationMs: row?._avg.durationMs ?? 0,
        };
      }),
    });
  } catch (error) {
    console.error("[costs] failed", error instanceof Error ? error.name : "error");
    return Response.json({ error: "Could not load costs." }, { status: 500 });
  }
}
