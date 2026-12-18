import { short } from '@/lib/trace-model';
import { timeText } from '@/lib/trace-time';

export default function TraceMemoEvent({ memo, zone }) {
  return <li className="tl-row tl-manual">
    <div className="tl-when">{timeText(memo.time, zone)}</div>
    <div className="tl-what min-w-0">
      <strong className="tl-chain">{memo.subject ? 'Subject memo' : 'On-chain memo'}</strong>
      <span className="tl-note whitespace-pre-wrap break-all">{memo.text}</span>
      <a className="tl-link" href={`https://solscan.io/tx/${encodeURIComponent(memo.signature)}`} target="_blank" rel="noreferrer">{short(memo.signature)} ↗</a>
    </div>
  </li>;
}