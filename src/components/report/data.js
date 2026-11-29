export const wallet='AffzFDKZbyMiU11zmVBoAqD25ugpr7xoWWyRyGigBEaU';
export const alertUrl='https://www.fbi.gov/investigate/cyber/alerts/2026/north-korea-responsible-for-6-billion-binance-attack';
export const chains=[['Ethereum','$3.8B','608 listed addresses'],['Bitcoin','$1.5B','19 listed addresses'],['Tron','$628M','TRX network'],['XRP','$300M','XRP Ledger'],['Solana','$96M','1 listed address']];
export const events = [
  ['20:05', 'XRP', 'Hot wallets drained', 'The opening XRP outflow was estimated at $233 million. The reported XRP chain total later reached $300 million.', '$233M'],
  ['20:10', 'Solana', 'Five transfers', 'An estimated 970,521 SOL left the Binance 2 hot wallet over 23 minutes.', '970,521 SOL'],
  ['20:10–20:33', 'Bitcoin', 'Nineteen addresses', 'Approximately 18,270 BTC was distributed across 19 listed addresses.', '18,270 BTC'],
  ['Time unspecified', 'Ethereum', 'Ether outflows', 'The case brief places Ethereum losses at $3.8 billion.', '$3.8B'],
  ['Time unspecified', 'Tron', 'Tron outflows', 'The case brief places Tron losses at $628 million.', '$628M'],
  ['Time unspecified', 'XRP', 'Ledger total', 'The reported total is $300 million, including the initial outflow.', '$300M'],
  ...['Arbitrum', 'Avalanche', 'Optimism', 'Base', 'Polygon'].map(n => ['Time unspecified', n, 'Additional network', `The brief names ${n} but gives no individual amount or timestamp.`]),
];