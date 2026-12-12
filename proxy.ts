import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const isPublicRoute = createRouteMatcher([
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/api(.*)",
  "/platforms/linkedin/oauth/callback(.*)",
]);

function isClerkCheck(pathname: string): boolean {
  return pathname.includes("_clerk_catchall_check");
}

function isLinkedInCallback(pathname: string): boolean {
  return pathname === "/platforms/linkedin/oauth/callback" || pathname.startsWith("/platforms/linkedin/oauth/callback/");
}

function signedInDestination(requestUrl: string, redirectTo: string | null): URL {
  const here = new URL(requestUrl);
  const home = new URL("/", here.origin);
  if (!redirectTo) return home;
  let target: URL;
  try {
    target = new URL(redirectTo, here.origin);
  } catch {
    return home;
  }
  if (target.origin !== here.origin) return home;
  if (target.pathname === "/sign-in" || target.pathname.startsWith("/sign-in/")) return home;
  if (target.pathname === "/sign-up" || target.pathname.startsWith("/sign-up/")) return home;
  return target;
}

function isNextDataRequest(request: { headers: Headers }): boolean {
  return (
    request.headers.get("rsc") === "1" ||
    request.headers.has("next-router-prefetch") ||
    request.headers.has("next-router-segment-prefetch")
  );
}

export default clerkMiddleware(async (auth, request) => {
  // A handshake or a data request must not be turned into another document redirect.
  if (request.nextUrl.searchParams.has("__clerk_handshake") || isNextDataRequest(request)) {
    const { userId } = await auth();
    if (!userId && !isPublicRoute(request)) await auth.protect();
    return;
  }
  const { userId } = await auth();
  if (
    userId &&
    isPublicRoute(request) &&
    !request.nextUrl.pathname.startsWith("/api") &&
    !isClerkCheck(request.nextUrl.pathname) &&
    !isLinkedInCallback(request.nextUrl.pathname)
  ) {
    return NextResponse.redirect(signedInDestination(request.url, request.nextUrl.searchParams.get("redirect_url")));
  }
  if (!userId && !isPublicRoute(request)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
    "/__clerk/:path*",
  ],
};
