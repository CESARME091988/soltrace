// Compact architecture diagram. Built from layout primitives rather than an
// image so it reflows on a phone, scales with the reader's font size and stays
// readable to a screen reader.
export default function BlogArchitecture() {
  return <div className="arch">
    <div className="arch-lane">
      <div className="arch-node">
        <b>Helius</b>
        <span>Solana history, transfers, program instructions</span>
      </div>
      <span className="arch-arrow" aria-hidden="true">→</span>
      <div className="arch-node">
        <b>Normalized transfers</b>
        <span>Exact base units, one identity per leg</span>
      </div>
      <span className="arch-arrow" aria-hidden="true">→</span>
      <div className="arch-node">
        <b>Reconciliation</b>
        <span>Repeats collapsed, conflicting rows quarantined</span>
      </div>
    </div>

    <div className="arch-lane arch-lane--price">
      <div className="arch-node">
        <b>CoinGecko</b>
        <span>Historical prices for public token identifiers</span>
      </div>
      <span className="arch-arrow" aria-hidden="true">→</span>
      <div className="arch-node">
        <b>Historical pricing</b>
        <span>Token + UTC hour cache, batched requests, pool candles</span>
      </div>
      <span className="arch-arrow" aria-hidden="true">→</span>
      <div className="arch-node">
        <b>Stored on the row</b>
        <span>Price, source, confidence, or an explicit unpriced state</span>
      </div>
    </div>

    <p className="arch-aside">
      <b>Separate fallback</b> Coinbase Exchange candles price SOL older than 365 days. That data does not come from CoinGecko.
    </p>

    <div className="arch-join" aria-hidden="true">↓</div>

    <div className="arch-node arch-node--wide">
      <b>Round trips, exits and bridges</b>
      <span>One inflow funds one set of counterparty groups; bridge and exchange legs never become churn</span>
    </div>

    <div className="arch-join" aria-hidden="true">↓</div>

    <div className="arch-node arch-node--wide arch-node--key">
      <b>Value Moved</b>
      <span>Received, sent, drained, classified outbound, not traced further</span>
    </div>

    <div className="arch-join" aria-hidden="true">↓</div>

    <div className="arch-node arch-node--wide">
      <b>Visual evidence</b>
      <span>Overview · Route map · Assets · Evidence</span>
    </div>
  </div>;
}