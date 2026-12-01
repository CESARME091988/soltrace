import { useState } from 'react';
import { Search } from 'lucide-react';
import { useNavigate } from '@tanstack/react-router';

export const addressSearchId = 'ws-address-search';

export default function AddressSearch() {
  const [value, setValue] = useState('');
  const navigate = useNavigate();
  function submit(event) {
    event.preventDefault();
    const address = value.trim();
    if (!address) return;
    void navigate({ to: '/trace', search: previous => ({ ...previous, address }) });
    setValue('');
  }
  return <form id={addressSearchId} className="ws-search" role="search" onSubmit={submit}>
    <Search size={13} aria-hidden="true" />
    <input id="ws-address" name="address" value={value} onChange={event => setValue(event.target.value)} placeholder="Search a Solana address" aria-label="Search a Solana address" spellCheck={false} autoCapitalize="none" autoComplete="off" maxLength={100} />
  </form>;
}