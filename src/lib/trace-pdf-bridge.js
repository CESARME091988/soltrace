import { formatUnits } from '@/components/Amount';
import { circleMintExplorer, circleNetworks } from '@/lib/circle-networks';

export function writeBridgeEvidence(movements, { heading, text, evidenceLink, keepTogether }) {
  if (!movements.length) return;
  keepTogether(5);
  heading('Circle bridge evidence');
  text('Only bridge paths already checked with Circle are included.');
  for (const { domain, amount, signature, mintTx } of movements) {
    const network = circleNetworks[domain] ?? `Circle domain ${domain}`;
    keepTogether(7);
    text(`Solana to ${network} | ${formatUnits(amount, 6)} USDC burned`, { bold: true });
    evidenceLink('Solana burn signature', signature, 'transaction');
    if (mintTx) text(`Destination mint reported by Circle: ${mintTx}`, { mono: true, url: circleMintExplorer(network, mintTx) });
    else text('Circle has not reported a destination mint transaction. Receipt is not verified.');
  }
}