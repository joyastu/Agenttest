import { Suspense } from "react";
import { AuthGate } from "@/components/auth-gate";
import { Costs } from "./costs";

export default function CostsPage() {
  return (
    <Suspense
      fallback={
        <main className="auth-page">
          <p>Loading costs…</p>
        </main>
      }
    >
      <AuthGate>
        <Costs />
      </AuthGate>
    </Suspense>
  );
}
