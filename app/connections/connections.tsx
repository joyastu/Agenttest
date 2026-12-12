"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import PlatformPicker, { type Platform } from "@/components/kokonutui/platform-picker";

type Row = {
  toolkit: string;
  label: string;
  connected: boolean;
};

const HINTS: Record<string, string> = {
  LINKEDIN: "Connect LinkedIn to post as yourself or a page you admin. You'll come back here.",
  GMAIL: "Sign in to send mail and save drafts. You'll come back here.",
};

export function Connections() {
  const search = useSearchParams();
  const returned = search.get("status");
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  const load = useCallback(async () => {
    setError("");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch("/api/connections", { signal: controller.signal });
      const data = (await response.json().catch(() => null)) as { connections?: Row[]; error?: string } | null;
      if (!response.ok) throw new Error(data?.error ?? "Could not load connections.");
      setRows(data?.connections ?? []);
    } catch (err) {
      setRows([]);
      const aborted = err instanceof DOMException && err.name === "AbortError";
      setError(aborted ? "Connections took too long to load. Refresh the page." : err instanceof Error ? err.message : "Could not load connections.");
    } finally {
      clearTimeout(timer);
      setReady(true);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    load().then(() => {
      if (cancelled) return;
    });
    return () => {
      cancelled = true;
    };
  }, [load, returned]);

  async function start(toolkit: string) {
    const response = await fetch("/api/connections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ toolkit }),
    });
    const data = (await response.json().catch(() => null)) as { url?: string; error?: string } | null;
    if (!response.ok || !data?.url) {
      const message = data?.error ?? "Could not start the connection.";
      setError(message);
      throw new Error(message);
    }
    window.location.assign(data.url);
    await new Promise(() => undefined);
  }

  async function disconnect(platform: Platform) {
    const response = await fetch("/api/connections", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ toolkit: platform.id.toUpperCase() }),
    });
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    if (!response.ok) {
      const message = data?.error ?? "Could not disconnect.";
      setError(message);
      throw new Error(message);
    }
    await load();
  }

  const platforms: Platform[] = rows.map((row) => ({
    id: row.toolkit.toLowerCase(),
    name: row.label,
    connected: row.connected ? 1 : 0,
    hint: HINTS[row.toolkit] ?? `You'll sign in on ${row.label} and come straight back.`,
  }));

  return (
    <main className="auth-page connections-page">
      <div className="connections">
        <p className="goal-label">
          <Link href="/">Back to chat</Link>
        </p>
        {returned === "failed" ? (
          <p className="error" role="alert">
            The connection did not finish. Try again.
          </p>
        ) : null}
        {returned === "success" ? <p className="done-when">Connected. Status is refreshed below.</p> : null}
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        {!ready ? <p>Loading connections…</p> : null}
        {ready && platforms.length === 0 && !error ? <p>No apps are configured.</p> : null}
        {ready && platforms.length > 0 ? (
          <PlatformPicker
            description="Pick LinkedIn or Gmail. The agent only uses the apps you connect."
            key={platforms.map((platform) => `${platform.id}:${platform.connected}`).join()}
            limit={platforms.length}
            onConnect={(platform) => start(platform.id.toUpperCase())}
            onDisconnect={disconnect}
            platforms={platforms}
            title="Connections"
          />
        ) : null}
      </div>
    </main>
  );
}
