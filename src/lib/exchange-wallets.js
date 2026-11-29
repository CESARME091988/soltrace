// Exact Solana-address matches only. Attribution comes from the linked public records.
const exchanges = new Map([
  ['5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9', 'Binance'],
  ['9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM', 'Binance'],
  ['BmFdpraQhkiDQE6SnfG5omcA1VwzqfXrwtNYBwWTymy6', 'KuCoin'],
  ['FWznbcNXWQuHTawe9RxvQ2LdCENssh12dsznf4RiouN5', 'Kraken'],
]);

export function exchangeWallet(address) {
  const name = exchanges.get(address);
  const whaleAlert = address === '5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9';
  return name ? { name, publisher: whaleAlert ? 'Whale Alert' : 'Arkham', source: whaleAlert ? 'https://whale-alert.io/transaction/solana/5YvwLFWubH1ob8JCNDLbPVioC3jtEZ8Maoz5WhNAs5cc8n9V2BjTWbixt6Ny5mddAKkN2SWJUR9y5kzede3ZTqk2' : `https://arkm.com/explorer/address/${address}` } : null;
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