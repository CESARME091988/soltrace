import { createFileRoute } from '@tanstack/react-router';

// Public sitemap. Lists the pages a crawler may index without signing in.
const SITE = 'https://sol-trace.app';
const PAGES = [
  ['/', null],
  ['/trace', null],
  ['/case-files', null],
  ['/case-file/binance', null],
  ['/wlfi', null],
  ['/knowledge', null],
  ['/roadmap', null],
  ['/community', null],
  ['/token', null],
  ['/token-roadmap', null],
  ['/payments', null],
  ['/blog/follow-the-money', '2026-12-18'],
];

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: async () => {
        const urls = PAGES.map(([path, lastmod]) => [
          '  <url>',
          `    <loc>${SITE}${path}</loc>`,
          ...(lastmod ? [`    <lastmod>${lastmod}</lastmod>`] : []),
          '  </url>',
        ].join('\n')).join('\n');
        const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
        return new Response(xml, {
          headers: {
            'content-type': 'application/xml; charset=utf-8',
            'cache-control': 'public, max-age=3600, s-maxage=3600',
          },
        });
      },
    },
  },
});