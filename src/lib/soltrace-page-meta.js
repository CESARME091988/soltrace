export function soltracePageMeta(title, description, { robots } = {}) {
  return { meta: [
    { title },
    { name: 'description', content: description },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    ...(robots ? [{ name: 'robots', content: robots }] : []),
  ] };
}

export function publishedInvestigationMeta(report) {
  if (!report) return soltracePageMeta('Published investigation | SolTrace', 'Explore an investigation published by a SolTrace user.');
  const { investigation: { wallet }, view: { rows, pages } } = report;
  const title = `Solana wallet investigation: ${wallet.slice(0, 8)}…${wallet.slice(-4)} | SolTrace`;
  const description = `This published SolTrace investigation recorded ${rows.length} unique ${rows.length === 1 ? 'transaction' : 'transactions'} across ${pages} ${pages === 1 ? 'page' : 'pages'} of on-chain history for Solana wallet ${wallet}.`;
  return soltracePageMeta(title, description);
}