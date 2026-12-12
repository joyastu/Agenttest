"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type AgentCost = {
  id: string;
  name: string;
  runs: number;
  avgCostUsd: number;
  avgLlmUsd: number;
  avgSearchUsd: number;
  avgDataUsd: number;
  avgImageUsd: number;
  totalCostUsd: number;
  llmCostUsd: number;
  searchCostUsd: number;
  dataCostUsd: number;
  imageCostUsd: number;
  avgDurationMs: number;
};

function money(value: number): string {
  if (!Number.isFinite(value)) return "$0";
  const rounded = Math.round(value * 1e6) / 1e6;
  const text = rounded.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
  return `$${text || "0"}`;
}

function duration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0 s";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

export function Costs() {
  const [rows, setRows] = useState<AgentCost[]>([]);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [perDay, setPerDay] = useState(10);
  const [agentId, setAgentId] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/costs")
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as { agents?: AgentCost[]; error?: string } | null;
        if (!response.ok) throw new Error(data?.error ?? "Could not load costs.");
        return data?.agents ?? [];
      })
      .then((agents) => {
        if (cancelled) return;
        setRows(agents);
        setAgentId(agents[0]?.id ?? "");
        setReady(true);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Could not load costs.");
        setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selected = rows.find((row) => row.id === agentId) ?? rows[0];
  const runsPerDay = Number.isFinite(perDay) && perDay > 0 ? perDay : 0;
  const day = (selected?.avgCostUsd ?? 0) * runsPerDay;
  const month = day * 30;

  return (
    <main className="auth-page connections-page">
      <div className="costs">
        <Link className="nav-link" href="/">
          Back to chat
        </Link>
        <h1>Costs</h1>
        {error ? <p className="error">{error}</p> : null}
        {!ready ? <p>Loading costs…</p> : null}
        {ready && rows.length === 0 ? <p>No agents yet. Use a template in the chat sidebar.</p> : null}
        {rows.length > 0 ? (
          <>
            <div className="projection">
              <label>
                At{" "}
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={Number.isFinite(perDay) ? perDay : 0}
                  aria-label="Posts per day"
                  onChange={(event) => setPerDay(Number(event.target.value))}
                />{" "}
                posts/day
              </label>
              <label>
                for{" "}
                <select
                  value={selected?.id ?? ""}
                  aria-label="Agent for the projection"
                  onChange={(event) => setAgentId(event.target.value)}
                >
                  {rows.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                → {money(day)}/day, {money(month)}/month
              </p>
              <p>
                LLM {money((selected?.avgLlmUsd ?? 0) * runsPerDay)} · search {money((selected?.avgSearchUsd ?? 0) * runsPerDay)} · data{" "}
                {money((selected?.avgDataUsd ?? 0) * runsPerDay)} · image {money((selected?.avgImageUsd ?? 0) * runsPerDay)}
              </p>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Agent</th>
                  <th>Runs</th>
                  <th>LLM</th>
                  <th>Search</th>
                  <th>Data</th>
                  <th>Image</th>
                  <th>Total</th>
                  <th>Avg time</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.name}</td>
                    <td>{row.runs}</td>
                    <td>{money(row.llmCostUsd)}</td>
                    <td>{money(row.searchCostUsd)}</td>
                    <td>{money(row.dataCostUsd)}</td>
                    <td>{money(row.imageCostUsd)}</td>
                    <td>{money(row.totalCostUsd)}</td>
                    <td>{duration(row.avgDurationMs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : null}
      </div>
    </main>
  );
}
