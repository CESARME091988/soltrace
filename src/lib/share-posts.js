export const platforms = [['x', 'X'], ['youtube', 'YouTube'], ['facebook', 'Facebook'], ['instagram', 'Instagram'], ['link', 'Copy Link']];
const cut = (s, n) => s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
export function sharePost(type, r, url) {
  const notes = [...r.facts, ...r.steps, ...r.narrative];
  const addresses = [...new Set([r.wallet, ...r.members])].filter(Boolean);
  const wallet = addresses.join('\n');
  if (type === 'x') return `${cut(r.summary, 280 - Math.max(url.length, 23) - r.wallet.length - 2)}\n${r.wallet}\n${url}`;
  if (type === 'thread') {
    const entries = [r.summary, `Starting wallet: ${r.wallet}`, ...r.facts, ...r.steps, ...r.narrative, `Explore the evidence: ${url}`];
    const rows = entries.flatMap(entry => {
      const lines = [];
      let line = '';
      for (const word of entry.split(/\s+/u)) {
        if (line && line.length + word.length + 1 > 245) { lines.push(line); line = ''; }
        line += `${line ? ' ' : ''}${cut(word, 245)}`;
      }
      return [...lines, line];
    });
    return rows.map((line, i) => `${i + 1}/ ${line}`).join('\n\n');
  }
  if (type === 'caption') return `${r.title}\n${url}\n\nWallets shown (full addresses)\n${[...new Set([...addresses, ...(r.graph?.nodes.flatMap(n => n.members) ?? [])])].join('\n')}`;
  const settings = {
    youtube: [5000, `00:00 Overview\n00:30 Wallet and scope\n01:00 Findings${r.steps.length ? '\n02:00 Follow the flow' : ''}\n\nFINDINGS\n${r.summary}\n\nWALLET AND SCOPE\n${wallet}\n\nEVIDENCE\n${notes.join('\n')}`],
    facebook: [63206, `${r.title}\n\n${r.summary}\n\nHere is what the available evidence shows and where its coverage ends:\n${notes.join('\n')}\n\nWallet: ${wallet}`],
    instagram: [2200, `${r.summary}\n\nWallet: ${r.wallet}\n\n${notes.slice(0, 3).join('\n')}\n\n#Solana #CryptoForensics #OnChain`],
    link: [5000, `${r.summary}\nWallet: ${r.wallet}\n${r.facts.join('\n')}`],
  };
  const [limit, body] = settings[type];
  return `${cut(body, limit - url.length - 20)}\n\nBack to SolTrace: ${url}`;
}