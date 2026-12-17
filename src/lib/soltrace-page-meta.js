export const soltraceSiteUrl = 'https://sol-trace.app';
export const soltraceSocialImage = 'https://media.base44.com/images/public/6b0c27a19f521d6095bea04b/e1ff83271530b08da837a5881fc69b0d_generated_image.png/v1/fill/w_1200,h_630,al_c,q_82,enc_jpeg/e1ff83271530b08da837a5881fc69b0d_generated_image.jpg';

export function soltracePageMeta(title, description, { robots, path } = {}) {
  const canonical = path ? new URL(path, soltraceSiteUrl).href : undefined;
  return { meta: [
    { title },
    { name: 'description', content: description },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    ...(canonical ? [{ property: 'og:url', content: canonical }] : []),
    ...(robots ? [{ name: 'robots', content: robots }] : []),
  ], ...(canonical ? { links: [{ rel: 'canonical', href: canonical }] } : {}) };
}

export function publishedInvestigationMeta(report, publicationId) {
  const options = { path: /^[A-Za-z0-9_-]{1,64}$/.test(publicationId ?? '') ? `/shared-investigations/${publicationId}` : undefined };
  if (!report) return soltracePageMeta('Published investigation | SolTrace', 'Explore an investigation published by a SolTrace user.', options);
  const { investigation: { wallet, name }, view: { rows, pages } } = report;
  // The published page is titled with the investigation's saved name, so a
  // shared link reads as the case it is rather than as a bare address.
  const saved = typeof name === 'string' ? name.trim() : '';
  const title = saved ? `${saved} | SolTrace` : `Solana wallet investigation: ${wallet.slice(0, 8)}…${wallet.slice(-4)} | SolTrace`;
  const description = `${saved ? `${saved}. ` : ''}This published SolTrace investigation recorded ${rows.length} unique ${rows.length === 1 ? 'transaction' : 'transactions'} across ${pages} ${pages === 1 ? 'page' : 'pages'} of on-chain history for Solana wallet ${wallet}.`;
  return soltracePageMeta(title, description, options);
}