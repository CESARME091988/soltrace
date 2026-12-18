import { useState } from 'react';
import { amountText } from '@/lib/trace-insights';

const shortAmount = hop => amountText(hop.units, hop.decimals, hop.token).replace(/(\.\d{2})\d+(?=\s)/, '$1');
import { clockText } from '@/lib/trace-time';
import { EVM_CHAINS, SUPPORTED_CHAIN_IDS } from '@/lib/cross-chain-config';

// One EVM verification form for the whole bridge list, above the table: pick the
// exit, paste the destination address from the bridge explorer, save. A row that
// already carries a parsed destination keeps it unless a new one is saved.
export default function BridgeVerifyForm({ hops, onVerify, status = {}, zone = 'utc' }) {
  const [chosen, setChosen] = useState('');
  const [value, setValue] = useState('');
  const [chain, setChain] = useState('ethereum');
  if (!hops.length) return null;
  const selected = chosen || hops[0].key;
  const hop = hops.find(item => item.key === selected) ?? hops[0];
  const check = status[hop.verificationKey];
  return <form
    className="bridge-verify mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end"
    onSubmit={event => {
      event.preventDefault();
      const next = value.trim();
      if (!/^0x[0-9a-fA-F]{40}$/.test(next)) return;
      onVerify(hop.key, next, chain);
    }}>
    <label className="grid min-w-0 gap-1">
      <span>Verify an EVM destination</span>
      <select className="w-full min-w-0" value={hop.key} onChange={event => { setChosen(event.target.value); setValue(''); }}>
        {hops.map(item => <option key={item.key} value={item.key}>
          {item.bridgeName} · {shortAmount(item)} · {clockText(item.time, zone).split(' ')[0]}
        </option>)}
      </select>
    </label>
    <label className="grid min-w-0 gap-1">
      <span>Destination address</span>
      <input
        className="w-full"
        value={value}
        spellCheck={false}
        placeholder="Paste EVM address"
        pattern="0x[0-9a-fA-F]{40}"
        title="Enter 0x followed by 40 hexadecimal characters"
        onChange={event => setValue(event.target.value)}/>
    </label>
    <label className="grid min-w-0 gap-1">
      <span>Destination chain</span>
      <select value={chain} onChange={event => setChain(event.target.value)}>
        {SUPPORTED_CHAIN_IDS.map(id => <option key={id} value={EVM_CHAINS[id].name.toLowerCase()}>{EVM_CHAINS[id].name}</option>)}
      </select>
    </label>
    <button type="submit" className="action" disabled={check === 'pending' || !value.trim()}>{check === 'pending' ? 'Checking…' : 'Verify address'}</button>
    {check === 'error' && <p className="xc-warn" role="status">The address could not be checked on this chain. Try again.</p>}
    {check === 'done' && <p className="doc-line" role="status">Check complete. See the bridge row for the result.</p>}
  </form>;
}