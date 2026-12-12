import { appUrl } from "@/lib/app-url";
import { fetchProfile } from "@/lib/linkedin/client";
import { exchangeLinkedInCode, saveLinkedInCredential, verifyLinkedInState } from "@/lib/linkedin-oauth";

function page(message: string, status: number): Response {
  const safe = message.replace(/[&<>"']/g, (char) => {
    if (char === "&") return "&amp;";
    if (char === "<") return "&lt;";
    if (char === ">") return "&gt;";
    if (char === '"') return "&quot;";
    return "&#39;";
  });
  const back = `${appUrl()}/connections`;
  return new Response(
    `<!doctype html><meta charset="utf-8"><title>LinkedIn</title><p>${safe}</p><p><a href="${back}">Back to connections</a></p>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const oauthError = url.searchParams.get("error")?.trim() ?? "";
  const oauthDescription = url.searchParams.get("error_description")?.trim() ?? "";
  if (oauthError || oauthDescription) {
    console.error("[linkedin] authorize failed", oauthError || "(no error)", oauthDescription || "(no error_description)");
    const message = oauthError && oauthDescription ? `${oauthError}: ${oauthDescription}` : oauthDescription || oauthError;
    return page(message, 400);
  }
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return page("Missing code or state.", 400);
  let userId: string;
  try {
    userId = verifyLinkedInState(state).userId;
  } catch (error) {
    const expired = error instanceof Error && error.message === "expired";
    return page(expired ? "That connection link expired. Try again." : "That connection link is not valid.", 400);
  }
  try {
    const token = await exchangeLinkedInCode(code);
    let label = "LinkedIn";
    try {
      const profile = await fetchProfile(token.accessToken);
      if (profile.fullName) label = `LinkedIn · ${profile.fullName}`;
    } catch {
      label = "LinkedIn";
    }
    await saveLinkedInCredential(userId, token, label);
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : "LinkedIn did not return a token.";
    console.error("[linkedin] callback failed", message.slice(0, 240));
    return page(message, 502);
  }
  return Response.redirect(`${appUrl()}/connections?status=success`, 302);
}
