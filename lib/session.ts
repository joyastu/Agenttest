import { createHash } from "node:crypto";
import { auth } from "@clerk/nextjs/server";

export function shortHash(userId: string): string {
  return createHash("sha256").update(userId).digest("hex").slice(0, 8);
}

export function rethrowNext(error: unknown): void {
  if (!error || typeof error !== "object" || !("digest" in error)) return;
  const digest = (error as { digest?: unknown }).digest;
  if (typeof digest === "string" && digest.startsWith("NEXT_")) throw error;
}

export async function requireUser(): Promise<{ userId: string; hash: string } | Response> {
  try {
    const { userId } = await auth();
    if (!userId) {
      return Response.json({ error: "Sign in required." }, { status: 401 });
    }
    return { userId, hash: shortHash(userId) };
  } catch (error) {
    rethrowNext(error);
    console.error("[auth] session failed", error);
    return Response.json(
      { error: "Sign-in is unavailable. Add the Clerk keys to .env and restart the server." },
      { status: 500 },
    );
  }
}
