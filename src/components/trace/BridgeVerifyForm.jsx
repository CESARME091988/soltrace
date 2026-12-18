import { useState } from 'react';
import { amountText } from '@/lib/trace-insights';
import { timeText } from '@/lib/trace-time';
import { hopChain } from '@/lib/bridge-hops';

// One EVM verification form for the whole bridge list, above the table: pick the
// exit, paste the destination address from the bridge explorer, save. A row that
// already carries a parsed destination keeps it unless a new one is saved.
export default function BridgeVerifyForm({ hops, destinations, onDestination, zone = 'utc' }) {
  const [chosen, setChosen] = useState('');
  const [value, setValue] = useState('');
  if (!hops.length) return null;
  const selected = chosen || hops[0].key;
  const hop = hops.find(item => item.key === selected) ?? hops[0];
  const current = destinations[hop.key] ?? hop.destAddress ?? '';
  return <form
    className="bridge-verify"
    onSubmit={event => {
      event.preventDefault();
      const next = value.trim();
      if (!next) return;
      onDestination(hop.key, next);
      setValue('');
    }}>
    <label>
      <span>Verify an EVM destination</span>
      <select value={hop.key} onChange={event => { setChosen(event.target.value); setValue(''); }}>
        {hops.map(item => <option key={item.key} value={item.key}>
          {item.bridgeName} · {amountText(item.units, item.decimals, item.token)} · {timeText(item.time, zone)}{hopChain(item) ? ` · ${hopChain(item)}` : ''}
        </option>)}
      </select>
    </label>
    <label>
      <span>Destination address</span>
      <input
        value={value}
        spellCheck={false}
        placeholder={current || 'Paste the destination address from the bridge explorer'}
        onChange={event => setValue(event.target.value)}/>
    </label>
    <button type="submit" className="action" disabled={!value.trim()}>{current ? 'Update destination' : 'Save destination'}</button>
  </form>;
}