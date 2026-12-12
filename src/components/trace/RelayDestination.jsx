import { useState } from 'react';
import { Check } from 'lucide-react';
import { isEvmAddress } from '@/lib/keccak';
import { EVM_CHAINS, SUPPORTED_CHAIN_IDS } from '@/lib/cross-chain-config';

// Relay publishes no public lookup by Solana signature, so the destination is
// confirmed from the wallet's own inflows once an address and chain are given.
export default function RelayDestination({ hop, onVerify, status }) {
  const [value, setValue] = useState('');
  const [chain, setChain] = useState('ethereum');
  const [error, setError] = useState('');
  const valid = isEvmAddress(value.trim());
  const busy = status === 'pending';

  function submit(event) {
    event.preventDefault();
    if (!valid) {
      setError('Enter a 0x address with 40 hexadecimal characters.');
      return;
    }
    setError('');
    onVerify?.(hop.key, value.trim(), chain);
  }

  return <form className="xc-relay" onSubmit={submit}>
    <p className="xc-meta xc-relay-hint">Paste an EVM destination address to verify and inspect its hops.</p>
    <label>
      <span>Destination EVM address</span>
      <input value={value} onChange={event => setValue(event.target.value)} placeholder="0x…" spellCheck={false} maxLength={42}/>
    </label>
    <label>
      <span>Destination chain</span>
      <select value={chain} onChange={event => setChain(event.target.value)}>
        {SUPPORTED_CHAIN_IDS.map(id => <option key={id} value={EVM_CHAINS[id].name.toLowerCase()}>{EVM_CHAINS[id].name}</option>)}
      </select>
    </label>
    <button type="submit" className="st-btn-quiet" disabled={!valid || busy}>
      <Check size={13} aria-hidden="true"/> {busy ? 'Checking address…' : 'Verify address'}
    </button>
    {status === 'error' && <p className="xc-warn">That address could not be read on {chain}. Try again in a moment.</p>}
    {error && <p className="xc-warn">{error}</p>}
  </form>;
}