const mint = 'WLFinEv6ypjkczcS83FZqFpgFZYwQXutRbxGe7oC16g';
const evidence = [
  ['Solana SPL mint', mint, 'token'],
  ['Creator', 'GKyu9dGWECwB1NhqK4VSVZLsgwYNRYMHo7rhxeTGvMNk', 'account'],
  ['First mint', '9K2KxrYBDQSUTWqPfg2rv4U9ewVbGkbLP4DoSNVXiw6X', 'account'],
];

export default function WlfiObject() {
  return <div className="rwrap wlfi-content">
    <small>01 / MINT, not a wallet</small>
    <h2 id="wlfi-object">The object.</h2>
    <p>This is the Solana SPL mint for World Liberty Financial (WLFI). It defines the token and its supply. It is not a wallet or the treasury.</p>
    <dl className="wlfi-evidence">
      {evidence.map(([label, address, path]) => <div key={label}>
        <dt>{label}</dt><dd><a className="font-mono break-all" href={`https://solscan.io/${path}/${address}`} target="_blank" rel="noreferrer">{address}</a></dd>
      </div>)}
      <div><dt>Decimals</dt><dd className="font-mono">6</dd></div>
      <div><dt>Supply snapshot</dt><dd className="font-mono">About 774.2 million WLFI</dd></div>
    </dl>
    <p>A Squad vault labeled <strong>WLFI - Treasury</strong> has appeared as an authority in <a href={`https://solscan.io/token/${mint}`} target="_blank" rel="noreferrer">Solscan</a>. In the reported snapshot, mint authority was still set.</p>
  </div>;
}