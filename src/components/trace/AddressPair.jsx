import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import '@/components/trace/address-pair.css';

const HEAD = 6;
const TAIL = 6;

const parts = address => {
  const text = String(address ?? '');
  if (text.length <= HEAD + TAIL + 1) return { head: text, tail: '', trimmed: false };
  return { head: text.slice(0, HEAD), tail: text.slice(-TAIL), trimmed: true };
};

// Characters that differ from the address being copied are marked, so the trick
// is visible even when both shortened ends look identical.
function Chars({ text, other }) {
  if (!other || other.length !== text.length) return <>{text}</>;
  return <>{text.split('').map((char, index) => (other[index] !== char
    ? <mark key={index} className="poison-diff">{char}</mark>
    : <span key={index}>{char}</span>))}</>;
}

async function copy(value, message) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(message);
  } catch {
    toast.error('Could not copy automatically. Select the text to copy it.');
  }
}

// A lookalike address and the real counterparty it copies, with the differing
// characters marked and each full address one click away.
export default function AddressPair({ lookalike, real }) {
  const a = parts(lookalike);
  const b = parts(real);
  // Nothing in the trace shows which side did real business, so the pair is
  // reported as unclear instead of guessing at a copy target.
  if (!real) return <p className="poison-pair">
    <span className="mono poison-lookalike" title={lookalike}><Chars text={a.head}/>{a.trimmed && '…'}<Chars text={a.tail}/></span>
    <button type="button" className="poison-copy" aria-label="Copy the lookalike address" title="Copy the lookalike address" onClick={() => copy(lookalike, 'Lookalike address copied.')}><Copy size={11} aria-hidden="true"/></button>
    <span className="poison-copies">Unclear which is real</span>
  </p>;
  // The real counterparty always leads, so the same row reads the same way in
  // every example and the copy target is never the attacker's address.
  return <p className="poison-pair">
    <span className="mono poison-real" title={real}><Chars text={b.head} other={a.head}/>{b.trimmed && '…'}<Chars text={b.tail} other={a.tail}/></span>
    <button type="button" className="poison-copy" aria-label="Copy the real counterparty address" title="Copy the real counterparty address" onClick={() => copy(real, 'Real address copied.')}><Copy size={11} aria-hidden="true"/></button>
    <span className="poison-copies">copied by</span>
    <span className="mono poison-lookalike" title={lookalike}><Chars text={a.head} other={b.head}/>{a.trimmed && '…'}<Chars text={a.tail} other={b.tail}/></span>
    <button type="button" className="poison-copy" aria-label="Copy the lookalike address" title="Copy the lookalike address" onClick={() => copy(lookalike, 'Lookalike address copied.')}><Copy size={11} aria-hidden="true"/></button>
  </p>;
}