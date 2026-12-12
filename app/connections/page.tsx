import { Suspense } from "react";
import { AuthGate } from "@/components/auth-gate";
import { Connections } from "./connections";

export default function ConnectionsPage() {
  return (
    <Suspense
      fallback={
        <main className="auth-page">
          <p>Loading connections…</p>
        </main>
      }
    >
      <AuthGate>
        <Connections />
      </AuthGate>
    </Suspense>
  );
}
