import { Section } from '@/components/blog/BlogProse';

const ENDPOINTS = [
  '/coins/solana/market_chart/range',
  '/coins/solana/contract/{mint}/market_chart/range',
  '/onchain/networks/solana/tokens/{mint}/pools',
  '/onchain/networks/solana/pools/{pool}/ohlcv/hour',
];

export default function BlogStack() {
  return <Section id="the-stack-and-why-i-chose-it" n="Stack" title="The stack, and why I chose it">
    <p>One person can only build something this size if each layer does one job well. These are the pieces SOLTRACE is made of, and the reason each one is there.</p>

    <div className="st-art-tablewrap">
      <table className="st-art-table st-art-table--stack">
        <caption>The tools behind SOLTRACE, and what each one saves me from building myself.</caption>
        <thead>
          <tr><th scope="col">Tool</th><th scope="col">Why it fits</th></tr>
        </thead>
        <tbody>
          <tr>
            <td>Base44</td>
            <td>Lets a solo builder ship and iterate on a full app fast, connected to the GitHub repo.</td>
          </tr>
          <tr>
            <td>TanStack Start, Router and Query, React 19, Vite</td>
            <td>A fast, typed frontend with good data caching.</td>
          </tr>
          <tr>
            <td>Helius Enhanced Transactions</td>
            <td>Parsed Solana history, so I don't decode raw instructions myself.</td>
          </tr>
          <tr>
            <td>CoinGecko API</td>
            <td>Called server-side only, so the API key never reaches the browser: historical prices for SOL and SPL tokens.
              <pre className="st-art-pre"><code>{ENDPOINTS.join('\n')}</code></pre>
            </td>
          </tr>
          <tr>
            <td>@xyflow/react and Recharts</td>
            <td>The money-flow graph and the timeline charts.</td>
          </tr>
        </tbody>
      </table>
    </div>

    <p className="st-art-stacknote">Building without reinventing the wheel: parsing comes from Helius, prices come from CoinGecko, and my time went into the investigation logic.</p>
  </Section>;
}