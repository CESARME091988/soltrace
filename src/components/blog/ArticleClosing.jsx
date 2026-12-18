import { Link } from '@tanstack/react-router';
import { Section, Note } from '@/components/blog/BlogProse';
import BlogGrok from '@/components/blog/BlogGrok';
import VideoEmbed from '@/components/blog/VideoEmbed';

const LINKS = [
  ['Start an investigation', '/trace', 'Free access · Sign-in required · No wallet connection.'],
  ['GitHub', 'https://github.com/CESARME091988/soltrace', 'Source, regression tests and stored fixtures.'],
  ['Demo video', 'https://youtu.be/vKX6-wGVyC4', 'A walkthrough of the trace document and Money Flow.'],
  ['X', 'https://x.com/SOLTRACEHQ', 'Build notes and new investigations.'],
  ['CoinGecko', 'https://www.coingecko.com/', 'The historical price data behind Value Moved.'],
];

export default function ArticleClosing() {
  return <>
    <Section id="engineering-for-incomplete-data" n="06" title="Engineering for incomplete data">
      <p>Most of the work in a tool like this is not the happy path.</p>
      <ul>
        <li><b>Persisted pages with a validated resume.</b> Each history page is written with the cursor that produced it, and a resumed run re-reads it only when that cursor still matches.</li>
        <li><b>Batching and caching.</b> One ranged request prices every pending leg of a token, and the result is cached per token and UTC hour.</li>
        <li><b>Budgets with pause and retry.</b> A pricing run stops after about 40 seconds or 30 tokens and hands control back, so the request always answers. Rate limits pause the run instead of looping.</li>
        <li><b>Duplicates removed, contradictions quarantined.</b> Exact repeats collapse to one leg; rows that disagree beyond a small tolerance are counted and withheld, not averaged.</li>
        <li><b>Unknown is not zero.</b> A missing price or time stays absent and is disclosed; it never becomes a zero that improves a total.</li>
        <li><b>Recompute, do not trust the blob.</b> Stored summary figures are treated as a snapshot, and the dollar fields are recomputed from the transfer rows on every read.</li>
      </ul>
      <Note tone="warn">
        <p>The 80 requests per minute and 9,000 per month are application settings that keep this app inside a free-tier allowance. They are not a provider guarantee, and they are not a distributed rate limiter.</p>
      </Note>
    </Section>

    <BlogGrok />

    <Section id="lessons-for-other-builders" n="07" title="What I'd tell another builder">
      <p>If I were starting again, these are the five things I'd keep in front of me.</p>
      <ul>
        <li><b>Match the price to the moment, and show which source produced it.</b> A figure without its source and confidence is a guess wearing a dollar sign.</li>
        <li><b>Name the population behind every number before I show the number.</b> Subject and transaction-wide totals are both useful and are not interchangeable.</li>
        <li><b>Conserve quantities before I aggregate anything.</b> Allocate, consume, and break ties deterministically.</li>
        <li><b>Keep observed activity, classification and proof as separate claims.</b> A deposit is observed, a bridge exit is classified, a settlement is proven somewhere else.</li>
        <li><b>Make unknown data visible.</b> A disclosed unpriced leg tells the reader how far a total can be trusted; a plausible estimate does not.</li>
      </ul>
      <p>The rest of what I learned, in more detail.</p>
      <ol>
        <li><b>Match the price to the moment, and expose the match.</b> Store the source and the confidence on the row, write the gap into the note, and let a reader see which produced a figure.</li>
        <li><b>Define the population behind every number.</b> Subject and transaction-wide totals are both useful and are not interchangeable, so name the population next to the figure.</li>
        <li><b>Conserve quantities before you aggregate.</b> Matching pairs one at a time lets the same quantity satisfy two claims. Allocate, consume, and break ties deterministically.</li>
        <li><b>Separate observed activity, classification and proof.</b> A deposit is observed, a bridge exit is classified, a settlement is proven somewhere else.</li>
        <li><b>Make unknown data visible.</b> A disclosed unpriced leg tells the reader how far a total can be trusted; a plausible estimate does not.</li>
      </ol>

      <h3>Current limitations</h3>
      <ul>
        <li>History and price coverage are partial, and unpriced legs are excluded from dollar totals.</li>
        <li>Round-trip detection is heuristic; only protocol and instruction evidence promotes a match to a verified flash loan.</li>
        <li>Bridge destination settlement is not verified.</li>
        <li>Cross-chain follow-up is limited to supported bridges and one or two EVM hops.</li>
        <li>The movement basis is not yet universal: some charts render a churn-free basis regardless of the broader view selector.</li>
      </ul>
    </Section>

    <Section id="explore-soltrace" n="08" title="Explore SOLTRACE">
      <p>The fastest way to judge the accounting is to run it on a wallet you already understand and compare the evidence table with what you expected.</p>

      <Link to="/trace" className="st-art-cta">Start an investigation</Link>
      <p className="st-art-cta-note">Free access · Sign-in required · No wallet connection.</p>

      <VideoEmbed caption="A short walkthrough of the trace document and the Money Flow views." />

      <ul className="st-art-links">
        {LINKS.map(([label, href, text]) => <li key={label}>
          {href.startsWith('/')
            ? <Link to={href}><b>{label}</b><span>{text}</span></Link>
            : <a href={href} target="_blank" rel="noopener noreferrer"><b>{label}</b><span>{text}</span></a>}
        </li>)}
      </ul>

      <p>Investigations can be published as public snapshots. A published snapshot currently has no revocation workflow, so publishing should be treated as permanent.</p>

      <p className="st-art-disclaimer">SolTrace reads finalized Solana transactions through Helius and historical reference prices through CoinGecko. Values are informational only, may differ from execution prices, and are not financial advice. Nothing here is a claim about who controls a wallet, a statement of incident loss, or an investment recommendation.</p>
    </Section>
  </>;
}