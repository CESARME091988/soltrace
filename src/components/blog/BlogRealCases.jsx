import { Link } from '@tanstack/react-router';
import { Section } from '@/components/blog/BlogProse';

// Two observations from the public case work. No accusation, no attribution:
// what the trace showed and what it made me change.
export default function BlogRealCases() {
  return <Section id="real-investigations" n="Case files" title="Real investigations">
    <p>Two things the live cases taught me, both of which changed the product.</p>

    <div className="st-cases">
      <Link to="/case-file/binance" className="st-case">
        <h3>Binance Breach · Case File 001</h3>
        <p>An unfiltered trace of the wallet hit 9,998 spam transactions, which is why I added a UTC date-range filter to New Investigation. Inside the incident window the trace shows one distribution wallet bridging out through Circle CCTP in 29 transactions totalling 3,135,685.91 USDC to one EVM recipient.</p>
        <span className="st-case-go">Open the case file →</span>
      </Link>

      <div className="st-case">
        <h3>Cleaning up clusters</h3>
        <p>Service accounts such as a Raydium vault, Phantom fee wallets and the OKX router were showing up as "linked wallets". I added a filter so shared infrastructure isn't counted as one actor.</p>
      </div>
    </div>

    <p><Link to="/case-files">All public case files</Link></p>
  </Section>;
}