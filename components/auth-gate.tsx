import { auth } from "@clerk/nextjs/server";
import { connection } from "next/server";
import { rethrowNext } from "@/lib/session";

export async function AuthGate({ children }: { children: React.ReactNode }) {
  await connection();
  try {
    const { userId } = await auth();
    if (userId) return children;
  } catch (error) {
    rethrowNext(error);
    console.error("[auth] page gate failed", error);
    return (
      <main className="auth-page">
        <p className="error" role="alert">
          Sign-in is unavailable. Add the Clerk keys to .env and restart the server.
        </p>
      </main>
    );
  }
  return (
    <main className="auth-page">
      <p>
        <a href="/sign-in">Sign in</a> to continue.
      </p>
    </main>
  );
}
