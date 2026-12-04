import { createFileRoute } from '@tanstack/react-router';

// Public token metadata for the TRACE token, served at /trace-token.json.
const METADATA = {
  name: 'SOLTRACE',
  symbol: 'TRACE',
  description: 'TRACE is the payment token for SolTrace investigations. It has a fixed supply of 1 billion tokens and a 0% token transfer tax.',
  image: 'https://sol-trace.app/trace-token.png',
  external_url: 'https://sol-trace.app',
};

export const Route = createFileRoute('/trace-token.json')({
  server: {
    handlers: {
      GET: async () => new Response(JSON.stringify(METADATA), {
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'public, max-age=3600, s-maxage=86400',
          'access-control-allow-origin': '*',
        },
      }),
    },
  },
});