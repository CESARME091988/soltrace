import { validWallet } from '@/lib/trace-model';

export default function TraceAddressField({ value, onChange, onFocus }) {
  const invalid = Boolean(value.trim()) && !validWallet(value.trim());
  return <div className="tracer-launch-head">
    <label htmlFor="trace-address">Solana wallet address</label>
    <input id="trace-address" className="mt-1 block w-full font-mono" name="address" form="trace-wallet-form" value={value} onChange={event => onChange(event.target.value)} onFocus={onFocus} placeholder="Search a Solana address" aria-describedby="trace-address-help" aria-invalid={invalid} spellCheck={false} autoCapitalize="none" autoComplete="off" />
    <p id="trace-address-help" aria-live="polite">{invalid ? 'Check the address and paste the full Solana wallet address.' : 'Paste a Solana wallet address, then click Trace wallet. No need to press Enter.'}</p>
  </div>;
}