import { circleMintExplorer } from '@/lib/circle-networks';

const explorerUrl = /(?<![\w/])https:\/\/solscan\.io\/(?:tx\/[1-9A-HJ-NP-Za-km-z]{64,90}|(?:account|token)\/[1-9A-HJ-NP-Za-km-z]{32,44})(?=$|[\s)\],;!?]|\.(?=\s|$))/u;
const mintHash = /(?<=Destination mint reported: )[a-zA-Z0-9]{32,66}(?=\.\s|\.$)/u;
const evidenceLinks = new RegExp(`(${explorerUrl.source}|${mintHash.source})`, 'u');

export default function SharedEvidenceText({ text }) {
  const network = /^Circle: Solana → ([^.]+)\./u.exec(text)?.[1];
  return text.split(evidenceLinks).map((part, index) => {
    if (index % 2 === 0) return part;
    const href = part.startsWith('https://') ? part : circleMintExplorer(network, part);
    return href ? <a key={index} className="break-all underline underline-offset-2" href={href} target="_blank" rel="noopener noreferrer">{part}</a> : part;
  });
}