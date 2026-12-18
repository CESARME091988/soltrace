// The engineering article at /blog/follow-the-money.
//
// Every figure quoted in the article was reproduced from the stored HYLO
// fixtures with the production modules at commit f3bcf65 on 2026-12-18.
// Nothing here is a live investigation or a private case record.

export const ARTICLE = {
  path: '/blog/follow-the-money',
  url: 'https://sol-trace.app/blog/follow-the-money',
  title: 'Follow the Money: Building SOLTRACE with Historical Prices and Onchain Evidence',
  subtitle: 'Why tracing a wallet requires more than adding up transfers—and how CoinGecko helps turn transaction history into an investigation.',
  description: 'How SOLTRACE turns Solana transaction history into an investigation: hop tracing, CoinGecko historical pricing with a stated source and confidence, quantity-conserving round-trip matching, and bridge evidence that keeps initiation separate from settlement.',
  eyebrow: 'Engineering · Wallet and onchain data',
  // Cover text, kept here so the hero renders it as real HTML.
  coverTitle: 'Follow the Money',
  coverSupport: ['Historical prices.', 'Onchain evidence.', 'Clearer investigations.'],
  author: 'Cesar Medellin',
  authorRole: 'SOLTRACE creator',
  authorUrl: 'https://x.com/SOLTRACEHQ',
  publishedLabel: 'December 18, 2026',
  // First publication, UTC. Not backdated: this is the timestamp the article was written to.
  published: '2026-12-18T00:25:23Z',
  modified: '2026-12-18T00:25:23Z',
  readingMinutes: 9,
  // The 1200x630 social card, stored with the project (see public/blog/follow-the-money).
  image: 'https://sol-trace.app/blog/follow-the-money/soltrace-cover-1200x630.png',
  imageAlt: 'SOLTRACE cover artwork on a near-black field: a mint-green subject node with thin luminous connections to smaller emerald, cyan, violet and gold nodes, with one dashed grey path fading out.',
};

export const BLOG_INDEX_PATH = '/blog/follow-the-money';

export const articleSections = [
  ['from-transaction-history-to-an-investigation', 'From transaction history to an investigation'],
  ['what-coingecko-contributes', 'What CoinGecko contributes'],
  ['counting-round-trips-without-counting-them-twice', 'Counting round trips without counting them twice'],
  ['a-bridge-initiation-is-not-a-verified-settlement', 'A bridge initiation is not a verified settlement'],
  ['what-the-hylo-fixture-taught-us', 'What the HYLO fixture taught us'],
  ['engineering-for-incomplete-data', 'Engineering for incomplete data'],
  ['lessons-for-other-builders', 'Lessons for other builders'],
  ['explore-soltrace', 'Explore SOLTRACE'],
];

export const articleHead = () => ({
  meta: [
    { title: ARTICLE.title },
    { name: 'description', content: ARTICLE.description },
    { name: 'author', content: ARTICLE.author },
    { name: 'robots', content: 'index,follow,max-image-preview:large' },
    { property: 'og:type', content: 'article' },
    { property: 'og:title', content: ARTICLE.title },
    { property: 'og:description', content: ARTICLE.description },
    { property: 'og:url', content: ARTICLE.url },
    { property: 'og:image', content: ARTICLE.image },
    { property: 'og:image:type', content: 'image/png' },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { property: 'og:image:alt', content: ARTICLE.imageAlt },
    { property: 'article:published_time', content: ARTICLE.published },
    { property: 'article:modified_time', content: ARTICLE.modified },
    { property: 'article:author', content: ARTICLE.author },
    { property: 'article:section', content: 'Engineering' },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:site', content: '@SOLTRACEHQ' },
    { name: 'twitter:title', content: ARTICLE.title },
    { name: 'twitter:description', content: ARTICLE.description },
    { name: 'twitter:image', content: ARTICLE.image },
    { name: 'twitter:image:alt', content: ARTICLE.imageAlt },
  ],
  links: [{ rel: 'canonical', href: ARTICLE.url }],
});

// Article structured data with the real author and the real publication dates.
export const articleJsonLd = () => ({
  '@context': 'https://schema.org',
  '@type': 'BlogPosting',
  mainEntityOfPage: { '@type': 'WebPage', '@id': ARTICLE.url },
  headline: ARTICLE.title,
  description: ARTICLE.description,
  image: [ARTICLE.image],
  datePublished: ARTICLE.published,
  dateModified: ARTICLE.modified,
  articleSection: 'Engineering',
  inLanguage: 'en',
  isAccessibleForFree: true,
  author: { '@type': 'Person', name: ARTICLE.author, url: ARTICLE.authorUrl },
  publisher: {
    '@type': 'Organization',
    name: 'SolTrace',
    url: 'https://sol-trace.app',
    logo: {
      '@type': 'ImageObject',
      url: 'https://media.base44.com/images/public/6b0c27a19f521d6095bea04b/421fdbeb325b3777ce371ca69cbb4177_logo.png',
    },
  },
});