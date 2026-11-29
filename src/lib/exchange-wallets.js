// Exact Solana-address matches only. Attribution comes from the linked public records.
const exchanges = new Map([
  ['9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM', 'Binance'],
  ['BmFdpraQhkiDQE6SnfG5omcA1VwzqfXrwtNYBwWTymy6', 'KuCoin'],
  ['FWznbcNXWQuHTawe9RxvQ2LdCENssh12dsznf4RiouN5', 'Kraken'],
]);

export function exchangeWallet(address) {
  const name = exchanges.get(address);
  return name ? { name, source: `https://arkm.com/explorer/address/${address}` } : null;
}

export function exchangeMapLabel(label, address) {
  const exchange = exchangeWallet(address);
  return exchange && !label.includes(exchange.name) ? `${exchange.name} · ${label}` : label;
}

export function exchangeGroupLabel(label, addresses) {
  if (addresses.length === 1) return exchangeMapLabel(label, addresses[0]);
  const names = [...new Set(addresses.map(address => exchangeWallet(address)?.name).filter(Boolean))];
  return names.length && !names.every(name => label.includes(name)) ? `${label} · includes ${names.join(', ')}` : label;
}