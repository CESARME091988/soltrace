import "@/lib/resize-observer-guard";
import { HeadContent, Outlet, Scripts, createRootRoute, useRouterState } from "@tanstack/react-router";
import { DefaultCatchBoundary } from "@/components/DefaultCatchBoundary";
import AppShell from "@/components/app/AppShell";

import { NotFound } from "@/components/NotFound";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/lib/AuthContext";
import GrokBotProvider from "@/components/grok/GrokBotProvider";
import { FeedbackProvider } from "@/components/feedback/FeedbackProvider";
import { soltraceSocialImage } from "@/lib/soltrace-page-meta";
import { Base44Scripts } from "base44:document";
import appCss from "@/index.css?url";

export const Route = createRootRoute({
  // Per-page <title>/meta come from each route's head(); this is the shared base.
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "SolTrace" },
      { name: "description", content: "SolTrace blockchain investigation workspace." },
      { property: "og:site_name", content: "SolTrace" },
      { property: "og:type", content: "website" },
      { property: "og:image", content: soltraceSocialImage },
      { property: "og:image:type", content: "image/jpeg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "SolTrace blockchain investigation workspace, with a mint-green transaction network on a dark background." },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    // No icon link: the platform adds the app's logo when serving.
    links: [
      { rel: "stylesheet", href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap' },
      { rel: "stylesheet", href: appCss },
    ],
  }),
  errorComponent: DefaultCatchBoundary,
  notFoundComponent: () => <NotFound />,
  shellComponent: RootDocument,
  component: RootComponent,
});

function RootComponent() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const bare = /^\/(login|register|forgot-password|reset-password|mfa)\/?$/.test(pathname);
  return (
    <AuthProvider>
      <FeedbackProvider>
        <GrokBotProvider>
          {bare ? <Outlet /> : <AppShell><Outlet /></AppShell>}

          <Toaster />
        </GrokBotProvider>
      </FeedbackProvider>
    </AuthProvider>
  );
}

// The document. There is no index.html: the server renders <html> from here.
function RootDocument({ children }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      {/* data-react-root: the builder's preview bridge looks for #root and falls back to this. */}
      <body data-react-root="true">
        {children}
        <Base44Scripts />
        <Scripts />
      </body>
    </html>
  );
}