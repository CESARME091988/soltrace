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
  modified: '2026-12-18T01:39:00Z',
  readingMinutes: 14,
  // The 1200x630 social card, stored with the project (see public/blog/follow-the-money).
  image: 'https://sol-trace.app/blog/follow-the-money/soltrace-cover-1200x630.png',
  imageAlt: 'SOLTRACE cover artwork on a near-black field: a mint-green subject node with thin luminous connections to smaller emerald, cyan, violet and gold nodes, with one dashed grey path fading out.',
};

export const BLOG_INDEX_PATH = '/blog/follow-the-money';

export const articleSections = [
  ['why-i-built-soltrace', 'Why I built SOLTRACE'],
  ['the-stack-and-why-i-chose-it', 'The stack, and why I chose it'],
  ['from-transaction-history-to-an-investigation', 'From transaction history to an investigation'],
  ['what-coingecko-contributes', 'What the CoinGecko API contributes'],
  ['counting-round-trips-without-counting-them-twice', 'Counting round trips without counting them twice'],
  ['a-bridge-initiation-is-not-a-verified-settlement', 'A bridge initiation is not a verified settlement'],
  ['real-investigations', 'Real investigations'],
  ['what-the-hylo-fixture-taught-us', 'What the HYLO fixture taught us'],
  ['engineering-for-incomplete-data', 'Engineering for incomplete data'],
  ['soltrace-x-grok-bot', 'SOLTRACE x Grok Bot'],
  ['lessons-for-other-builders', "What I'd tell another builder"],
  ['explore-soltrace', 'Explore SOLTRACE'],
];

// Product screenshots. Drop the uploaded image URL into `src` and it replaces the
// labelled slot; the caption stays as written.
export const ARTICLE_SHOTS = [
  {
    id: 'trace',
    label: 'The trace document',
    caption: 'The investigation summary for one Solana wallet: observed transfer direction and assets, counterparty concentration, timing and transaction activity.',
    src: 'https://base44.app/api/apps/6b0c27a19f521d6095bea04b/files/mp/public/6b0c27a19f521d6095bea04b/196ed8f67aa8105c3fef96d72b2b82c9_d.png',
    alt: 'SOLTRACE investigation summary for a Solana wallet, showing observed patterns, transfer direction and assets, counterparty concentration, timing and transaction activity.',
  },
  {
    id: 'money-flow',
    label: 'The money-flow graph',
    caption: 'The Counterparties map in Binance Breach Case File 001, showing the reported Solana fund flow from Binance 2 through the listed wallet toward USDC swaps, Circle CCTP and a separate detour.',
    src: 'https://base44.app/api/apps/6b0c27a19f521d6095bea04b/files/mp/public/6b0c27a19f521d6095bea04b/adcf9883daf579681ff3c0e720749f46_c.png',
    alt: 'SOLTRACE Counterparties map from Binance Breach Case File 001, with nodes for Binance 2, the listed wallet, USDC swaps, Circle CCTP and a separate detour, connected by labelled SOL and USDC flows.',
  },
  {
    id: 'case-file',
    label: 'A case file',
    caption: 'Binance Breach Case File 001, a public case file with the reported chain exposure by chain and the reported incident timeline.',
    src: 'https://base44.app/api/apps/6b0c27a19f521d6095bea04b/files/mp/public/6b0c27a19f521d6095bea04b/1af334648cbbcccd600e386a5f51dc7f_b.png',
    alt: 'The public Binance Breach Case File 001 page on SOLTRACE, showing reported chain exposure for Ethereum, Bitcoin, Tron, XRP and Solana, and history cards from the reported incident timeline.',
  },
];

export const ARTICLE_VIDEO = {
  id: 'vKX6-wGVyC4',
  url: 'https://youtu.be/vKX6-wGVyC4',
  title: 'SOLTRACE walkthrough: the trace document and Money Flow',
};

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