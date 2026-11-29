const explorerUrl = /https:\/\/solscan\.io\/(?:tx\/[1-9A-HJ-NP-Za-km-z]{64,90}|(?:account|token)\/[1-9A-HJ-NP-Za-km-z]{32,44})/u;
const evidenceLinks = new RegExp(`(?<![\\w/])(${explorerUrl.source})(?=$|[\\s)\\],;!?]|\\.(?=\\s|$))`, 'u');

export default function SharedEvidenceText({ text }) {
  return text.split(evidenceLinks).map((part, index) => index % 2 === 0 ? part : (
    <a key={index} className="break-all underline underline-offset-2" href={part} target="_blank" rel="noopener noreferrer">{part}</a>
  ));
}