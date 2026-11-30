const clusters = [
  { chain: 'SOLANA / WLFI', title: 'WLFI mint', nodes: ['WLFI token accounts', 'WLFI holders'], tone: 'solana' },
  { chain: 'ETHEREUM / WLFI', title: 'WLFI contract', nodes: ['Blacklist function', 'Sun’s holdings (allegation)'], tone: 'ethereum' },
  { chain: 'SOLANA / USD1', title: 'USD1 mint', nodes: ['USD1 token accounts'], tone: 'usd1' },
];

export default function WlfiMap() {
  return <figure className="wlfi-map">
    <div className="wlfi-clusters">
      {clusters.map(({ chain, title, nodes, tone }) => <div className="wlfi-cluster" data-tone={tone} key={chain}>
        <small>{chain}</small>
        <div className="wlfi-node wlfi-node-root">{title}</div>
        <ul>{nodes.map(node => <li className="wlfi-node" key={node}>{node}</li>)}</ul>
        {tone === 'ethereum' && <div className="wlfi-node mt-3">Strategic Reserve ETH sale</div>}
      </div>)}
    </div>
    <figcaption>Lines show relationships within each cluster, not transfers. The Ethereum ETH sale is not connected to the Solana mint.</figcaption>
  </figure>;
}