import { createFileRoute } from '@tanstack/react-router';

// Public logo for the TRACE token. Served at /trace-token.png so wallets can load it without signing in.
const LOGO_URL = 'https://base44.app/api/apps/6b0c27a19f521d6095bea04b/files/mp/public/6b0c27a19f521d6095bea04b/27a09d245f2ae1ffaa746c6578ac34dd_trace-token.png';

export const Route = createFileRoute('/trace-token.png')({
  server: {
    handlers: {
      GET: async () => {
        const upstream = await fetch(LOGO_URL);
        if (!upstream.ok) return new Response('Logo unavailable', { status: 502 });
        return new Response(await upstream.arrayBuffer(), {
          headers: {
            'content-type': 'image/png',
            'cache-control': 'public, max-age=3600, s-maxage=86400',
          },
        });
      },
    },
  },
});