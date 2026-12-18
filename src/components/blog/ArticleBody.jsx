import { Section, Note } from '@/components/blog/BlogProse';
import ArticleFigure from '@/components/blog/ArticleFigure';
import BlogPipeline from '@/components/blog/BlogPipeline';
import BlogArchitecture from '@/components/blog/BlogArchitecture';
import BlogRoundTrip from '@/components/blog/BlogRoundTrip';
import BlogSpine from '@/components/blog/BlogSpine';
import BlogShots from '@/components/blog/BlogShots';

const VIEWS = [
  ['Overview', 'Headline figures on one movement basis, the strongest relationships, and a strip that follows your selection.'],
  ['Route map', 'The graph, with filters, camera and playback. Direct flow keeps movements with a real subject endpoint; expanded context adds legs between counterparties.'],
  ['Assets', 'The token mix behind the priced legs.'],
  ['Evidence', 'The row-level table: amount, historical price, source, confidence, and the rows with no price.'],
];

export default function ArticleBody() {
  return <>
    <p className="st-art-pull">A wallet can show the same value moving repeatedly. Adding every transfer produces a number—but does it answer the question you meant to ask?</p>

    <p className="st-art-lede">Paste a Solana address into an explorer and you get transactions: signatures, timestamps, amounts, counterparties. Everything is there and almost nothing is answered, because the list does not say which movements are the same money coming back, which are swaps, and which are payments to an address that will never send anything back. Every dollar figure on the page is priced at the moment of the transfer through the CoinGecko API.</p>

    <p>SOLTRACE starts from a public Solana address and produces an investigation: what arrived, what left, what the trace can attribute to an exit, and what it could not follow.</p>

    <Section id="from-transaction-history-to-an-investigation" n="01" title="From transaction history to an investigation">
      <p>The pipeline is short to describe and long to get right.</p>
      <ol>
        <li><b>A public address.</b> No wallet connection, no signature, no key material.</li>
        <li><b>History retrieval.</b> Helius Enhanced Transactions, 100 per page, finalized only. Each page is written before the next request, which makes a run resumable.</li>
        <li><b>Hop tracing.</b> Every counterparty becomes another page, up to the chosen depth and page budget. A seen set keeps a wallet from being read twice.</li>
        <li><b>Historical pricing.</b> Every leg is priced at its own block time, or marked unpriced. Nothing in the accounting uses today's price.</li>
        <li><b>Reconciliation.</b> Repeats collapse, contradictions are quarantined, round trips are separated, exits are classified before any total.</li>
        <li><b>A visual investigation.</b> Overview, network, timeline and the Money Flow module, exportable and shareable as a snapshot.</li>
      </ol>

      <ArticleFigure label="Figure 1" title="How SOLTRACE processes an investigation" caption="The four stages in order: retrieval from Helius, historical pricing from CoinGecko, reconciliation into one accounted population, then the visual investigation. This is a diagram of the pipeline, not a transaction graph.">
        <BlogPipeline />
      </ArticleFigure>

      <ul className="st-art-facts">
        <li><b>Tracing</b>Requires sign-in</li>
        <li><b>Wallet connection</b>Not required</li>
        <li><b>Access</b>Free today, no payment step</li>
        <li><b>This article</b>No sign-in, no wallet</li>
      </ul>

      <p>Money Flow is where the accounting becomes visible: four views over one population.</p>

      <ul className="st-art-views">
        {VIEWS.map(([name, text]) => <li key={name}>
          <h3>{name}</h3>
          <p>{text}</p>
        </li>)}
      </ul>

      <p>Two populations sit behind every figure. The <b>subject population</b> is what the wallet itself sent and received; the <b>transaction-wide</b> one also counts legs between two counterparties in the same transactions. They are never added together, and coverage is reported for each.</p>

      <ArticleFigure label="Schematic" caption="What the route map has to explain: legs into and out of a subject wallet, an exit to a bridge program, and a leg the pricing pipeline could not value. A schematic drawing, not a screenshot of a live investigation.">
        <BlogSpine />
      </ArticleFigure>
    </Section>

    <BlogShots />

    <Section id="what-coingecko-contributes" n="02" title="What the CoinGecko API contributes">
      <p>Helius knows what happened: which programs ran, which token accounts moved, how much moved where. It does not know what those tokens were worth at that moment. That is the second input, and it comes from CoinGecko. Each leg is priced at its own block time, and the result is stored on the row: the price, the source, a confidence category, and a note when the match involved a gap.</p>

      <h3>How a leg gets a price</h3>
      <ol>
        <li><b>Token and UTC-hour cache.</b> A price is cached per token per hourly bucket, so a second trace in the same hour costs no request.</li>
        <li><b>Batched coin history.</b> Pending legs of one token are priced from one ranged request, so transfers are not requests.</li>
        <li><b>Pool candles.</b> Where coin history has no usable point, hourly candles from the token's strongest pool are tried and cached the same way.</li>
        <li><b>Unpriced.</b> If none of that works, the leg is marked unpriced with a reason and excluded from every dollar total.</li>
      </ol>

      <h3>What "exact" means here</h3>
      <p>"Exact" is a matching category, not a claim of tick accuracy: a point in the same hour counts, and where the data is daily, the same UTC day does. Otherwise the nearest point is used and the gap is written into the row. Coin history may reach seven days; the pool fallback stops at six hours.</p>

      <Note tone="warn">
        <p><b>A reference price is not an execution price.</b> A swap can fill far from the hourly candle, especially in a thin pool or a violent move. The dollar figures are historical reference values, informational only.</p>
      </Note>

      <p>CoinGecko requests carry public token identifiers and time ranges. Wallet addresses, notes and case labels are not sent to CoinGecko. That describes these requests, not every provider: Helius necessarily receives the addresses being traced.</p>

      <p>An unpriced leg is not a zero. It keeps its amount, endpoints and time, is disclosed beside the totals, and is left out of them. A total built from partial pricing is smaller than the movement it describes, so coverage sits next to the figure. Stored prices also survive an outage, and SOL older than 365 days is priced from Coinbase Exchange candles, a separate source labelled as one. The current-price estimate on the exploratory timeline never enters a Value Moved figure.</p>

      <ArticleFigure label="Figure 2" caption="Two inputs, one accounting layer. Helius supplies normalized transfers; CoinGecko supplies historical prices with a source and a confidence. The dashed line is the separate SOL fallback, which is not CoinGecko data.">
        <BlogArchitecture />
      </ArticleFigure>
    </Section>

    <Section id="counting-round-trips-without-counting-them-twice" n="03" title="Counting round trips without counting them twice">
      <p>A flash loan, an arbitrage, a collateral shuffle: the same value enters and leaves inside one transaction, sometimes with a small fee attached. Add both sides and you have counted borrowed principal as movement.</p>

      <p>Round trips are matched in two places. Inside one transaction, an inflow is compared with outflows of the same token, grouped by counterparty, within 5%. Across transactions, an inflow and an outflow of the same token within 60 seconds are compared the same way. Wrapped and native SOL are one token, because a wrap is not a change of asset.</p>

      <p>The improvement that mattered was allocation, not tolerance. An early version matched quantities one pair at a time, which let a single inflow satisfy two full returns. The current version allocates: one inflow funds one set of counterparty groups, each group is consumed once, and ties are broken by a fixed order (the counterparty that sent the funds first, then exactness, then size). A thousand seeded orderings of the fixture below classify identically.</p>

      <ArticleFigure label="Figure 3" caption="Allocation, not matching. The inflow commits to one set of counterparty groups; the remaining group is a separate receipt. Bridge and exchange legs, and verified refunds, are held out of this comparison entirely.">
        <BlogRoundTrip />
      </ArticleFigure>

      <p>Bridge legs, exchange legs and verified refunds are protected before matching starts.</p>

      <h3>Three different claims</h3>
      <p>The app separates a <b>matched round trip</b>, where an inflow and its return fit the rules above; <b>suspected flash-loan activity</b>, where the pattern fits but no transaction evidence was available; and a <b>flash loan with protocol and instruction evidence</b>, where the transaction ran a known flash-loan program and its type names the instruction. Only the third is called verified.</p>

      <Note>
        <p>Round-trip dollars count matched legs, potentially both sides. They are not borrowed principal and not a loss figure.</p>
      </Note>
    </Section>

    <Section id="a-bridge-initiation-is-not-a-verified-settlement" n="04" title="A bridge initiation is not a verified settlement">
      <p>Bridges are where a trace stops being able to see. A deposit to a bridge program on Solana is an observable event. What happens on the other side is a different chain, provider and clock.</p>

      <p>SOLTRACE reconciles requests rather than counting deposits. Each detected hop becomes a request tied to the leg that funded it. When a provider returns funds, the refund is matched to its request at a stated confidence level and cancels the corresponding initiation instead of adding to it. What remains is net bridge value, and the request states stay separate: initiated, refunded, outstanding, settled, failed, unresolved. Destination settlement is not verified, and the interface says so.</p>

      <h3>Classified outbound</h3>
      <p>The figure once called "actually exited" is now <b>classified outbound</b>: net bridge value, legs to labelled exchanges, and the net amount sent to counterparties that also sent funds back, capped at what the wallet actually drained. It is what the trace can attribute to an exit under its own rules. It is not all observed outbound movement, which is far larger, and it is not a loss estimate.</p>

      <p>Anything the wallet paid that never sent anything back sits in a different bucket, <b>not traced further</b>, reported beside classified outbound rather than folded into it.</p>

      <h3>How far the follow-up goes</h3>
      <p>For supported bridges the app resolves a destination chain, address and amount, and an EVM view can read that wallet on Ethereum, Base or Arbitrum, one or two hops deep. That is destination follow-up, not recursive multichain tracing.</p>
    </Section>
  </>;
}