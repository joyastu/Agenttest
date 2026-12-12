import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";

export const metadata: Metadata = {
  title: "Chat",
  description: "A chat with one deep agent",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <ClerkProvider
          dynamic
          signInUrl="/sign-in"
          signUpUrl="/sign-up"
          // The session cookie is enough. Refreshing the route on every activation
          // was reloading the document and activating the session again.
          // @ts-expect-error The server provider type omits this prop; the client provider still reads it.
          __internal_invokeMiddlewareOnAuthStateChange={false}
        >
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
