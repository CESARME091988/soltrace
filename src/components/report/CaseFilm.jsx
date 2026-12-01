import NetworkScene from '@/components/report/NetworkScene';
import { wallet } from '@/components/report/data';
import { binanceHotWallet, detourWallet } from '@/lib/case-solana-transactions';

const films = {
  '001': {
    title: 'From Binance 2 to the listed wallet',
    summary: 'Five reported Solana transfers sent about 970,521 SOL to the listed recipient. The detour wallet represents a separate downstream branch, not the destination of the entire amount.',
    labels: [['Green · Binance 2 source hot wallet', binanceHotWallet], ['Violet · listed Solana recipient', wallet], ['White · downstream detour wallet', detourWallet]],
    caption: 'Five transfers to the recipient; the detour is a separate downstream branch.',
    graph: { nodes: [{ x: -1.65, y: .15, z: .3, hop: 0 }, { x: 0, y: .15, z: -.4, hop: 1 }, { x: 1.55, y: -.68, z: .55, hop: 3 }], edges: [[0, 1], [1, 2]], emphasize: true },
  },
  '002': {
    title: 'Two chains, no established transfer',
    summary: 'The Strategic Reserve sale was on Ethereum. No public evidence in this case shows that its proceeds reached the Solana mint.',
    labels: [['Violet · WLFI Solana token mint, not a wallet', 'WLFinEv6ypjkczcS83FZqFpgFZYwQXutRbxGe7oC16g'], ['White · Strategic Reserve, reported Ethereum wallet label', null]],
    caption: 'No established transfer between these chains.',
    graph: { nodes: [{ x: -1.35, y: .43, z: -.42, hop: 1 }, { x: 1.35, y: -.43, z: .42, hop: 3 }], edges: [], emphasize: true },
  },
};
export default function CaseFilm({ id }) {
  const film = films[id];
  return <section className="scene case-network-scene" aria-labelledby={`film-${id}`}><div className="rwrap grid items-center gap-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    <div><small>CASE {id} / 3D NETWORK</small><h2 id={`film-${id}`}>{film.title}</h2><p>{film.summary}</p>
      <dl className="my-5 grid gap-3">{film.labels.map(([label, address]) => <div key={label}><dt className="font-semibold">{label}</dt><dd>{address ? <a className="break-all font-mono text-sm" href={`https://solscan.io/${id === '002' ? 'token' : 'account'}/${address}`} target="_blank" rel="noreferrer">{address}</a> : <span className="text-sm text-muted-foreground">Address not supplied in this case file.</span>}</dd></div>)}</dl>
    </div>
    <NetworkScene graph={film.graph} caption={film.caption} />
  </div></section>;
}