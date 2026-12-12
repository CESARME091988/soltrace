import { useState } from 'react';
import { Check } from 'lucide-react';
import { isEvmAddress } from '@/lib/keccak';

// Relay publishes no public lookup by Solana signature, so the destination can
// be confirmed from the wallet's own inflows when an address is supplied.
export default function RelayDestination({ hop, onVerify }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const valid = isEvmAddress(value.trim());

  function submit(event) {
    event.preventDefault();
    if (!valid) {
      setError('Enter a 0x address with 40 hexadecimal characters.');
      return;
    }
    setError('');
    onVerify?.(hop.key, value.trim(), hop.crossChain?.destChainName || hop.destChain || '');
  }

  return <form className="xc-relay" onSubmit={submit}>
    <label>
      <span>Paste the destination EVM address to verify</span>
      <input value={value} onChange={event => setValue(event.target.value)} placeholder="0x…" spellCheck={false} maxLength={42}/>
    </label>
    <button type="submit" className="st-btn-quiet" disabled={!valid}><Check size={13} aria-hidden="true"/> Verify address</button>
    {error && <p className="xc-warn">{error}</p>}
  </form>;
}