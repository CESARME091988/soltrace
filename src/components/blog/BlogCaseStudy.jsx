import { Section, Note } from '@/components/blog/BlogProse';

const usd = value => `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function BlogCaseStudy() {
  return <Section id="what-the-hylo-fixture-taught-us" n="05" title="What the HYLO fixture taught us">
    <p>One stored fixture is part of the regression suite and the only dataset quoted here. It is a <b>partial test fixture</b>: a sample of one wallet's history kept in the repository so the accounting rules can be re-run without the network or any user's data. It is not a new investigation or an incident reconstruction.</p>

    <div className="st-art-headline">
      <p className="st-art-headline-label">Classified outbound</p>
      <p className="st-art-headline-value">{usd(6252253.67)}</p>
      <p className="st-art-headline-note">What the trace can attribute to an exit under its own rules. This is the figure that lines up with the roughly $6M reported for this exploit; it is not a total loss estimate.</p>
    </div>

    <div className="st-art-cycled">
      <p className="st-art-cycled-label">Gross volume cycled, not losses</p>
      <dl>
        <div><dt>Subject gross flow</dt><dd>{usd(1037963897.79)}</dd></div>
        <div><dt>Not traced further</dt><dd>{usd(160318465.11)}</dd></div>
      </dl>
      <p className="st-art-cycled-note">Both figures count legs, not principal. Neither one is an incident loss.</p>
    </div>

    <div className="st-art-repro">
      <h3>Reproduction record</h3>
      <dl>
        <dt>Commit</dt>
        <dd>f3bcf651382ff5ae59e5f78d34e5024bd40c7ba5</dd>
        <dt>Fixtures</dt>
        <dd>src/tests/fixtures/hylo-trace.json · src/tests/fixtures/hylo-priced.json</dd>
        <dt>Procedure</dt>
        <dd>A Node script bundles the production modules and runs buildValueAnalytics, prepareRows, reconcileBridges and churnClasses over the two files, with no network calls.</dd>
        <dt>Analysis date</dt>
        <dd>2026-12-18 (UTC)</dd>
        <dt>Scope</dt>
        <dd>159 stored transactions from a three-page run, 538 transfer legs, wallet 7FLVBY…FoXE</dd>
      </dl>
    </div>

    <p>Every figure below was reproduced with the current code. One number moved: an earlier audit pass reported 100 matched round-trip legs, and the production path, which also protects legs a detected bridge hop used, gives 98 on the same rows. The rest reproduced exactly: the same stored data lands on the same numbers.</p>

    <h3>Populations and coverage</h3>
    <div className="st-art-tablewrap">
      <table className="st-art-table">
        <caption>Table 1. Two populations from the same fixture. The transaction-wide figures include legs between two counterparties and are never added to the subject's totals.</caption>
        <thead>
          <tr><th scope="col">Measure</th><th scope="col" className="num">Value</th><th scope="col">Scope</th></tr>
        </thead>
        <tbody>
          <tr><td>Stored transactions</td><td className="num">159</td><td className="note">three pages</td></tr>
          <tr><td>Stored transfer legs</td><td className="num">538</td><td className="note">all legs in those transactions</td></tr>
          <tr><td>Subject legs</td><td className="num">405</td><td className="note">403 priced, 2 unpriced</td></tr>
          <tr><td>All stored legs, priced</td><td className="num">505</td><td className="note">33 unpriced</td></tr>
          <tr><td>Subject gross flow</td><td className="num">{usd(1037963897.79)}</td><td className="note">subject legs, both directions, churn included</td></tr>
          <tr><td>Transaction-wide gross flow</td><td className="num">{usd(1048271475.24)}</td><td className="note">every priced leg in those transactions</td></tr>
        </tbody>
      </table>
    </div>

    <h3>What the trace could classify</h3>
    <div className="st-art-tablewrap">
      <table className="st-art-table">
        <caption>Table 2. Classified outbound is what the trace can attribute to an exit under its own rules. It is not all observed outbound movement, and the row beneath it is not optional context.</caption>
        <thead>
          <tr><th scope="col">Bucket</th><th scope="col" className="num">Value</th><th scope="col">Basis</th></tr>
        </thead>
        <tbody>
          <tr data-emphasis><td>Classified outbound</td><td className="num">{usd(6252253.67)}</td><td className="note">bridge net + labelled exchanges + netted counterparties, capped at drained</td></tr>
          <tr><td>Bridge component</td><td className="num">{usd(6090354.18)}</td><td className="note">net of verified refunds, 38 outbound requests</td></tr>
          <tr><td>Labelled exchange component</td><td className="num">{usd(0)}</td><td className="note">no labelled exchange destination in this sample</td></tr>
          <tr><td>Netted counterparties</td><td className="num">{usd(161899.49)}</td><td className="note">addresses that sent funds back</td></tr>
          <tr data-emphasis><td>Not traced further</td><td className="num">{usd(160318465.11)}</td><td className="note">88 counterparties that never sent anything back</td></tr>
        </tbody>
      </table>
    </div>

    <Note tone="risk">
      <p><b>Classified outbound is a small part of the movement.</b> The sample shows {usd(6252253.67)} the trace could attribute to an exit and {usd(160318465.11)} paid to counterparties it did not follow further. Reading the first figure as the amount that left the wallet would be wrong.</p>
      <p>A zero exchange component means no exchange was classified in this sample. It is not evidence that no exchange received funds.</p>
    </Note>

    <h3>Round trips</h3>
    <div className="st-art-tablewrap">
      <table className="st-art-table">
        <caption>Table 3. Matched round trips in the same sample. The dollar figure counts matched legs, potentially both sides of a match, so it is not borrowed principal.</caption>
        <thead>
          <tr><th scope="col">Measure</th><th scope="col" className="num">Value</th><th scope="col">Note</th></tr>
        </thead>
        <tbody>
          <tr><td>Matched round-trip legs</td><td className="num">98</td><td className="note">across 60 matched groups</td></tr>
          <tr><td>Transactions involved</td><td className="num">18</td><td className="note">the pattern repeats inside single transactions</td></tr>
          <tr><td>Span of those legs</td><td className="num">877 s</td><td className="note">about 14 minutes and 37 seconds</td></tr>
          <tr><td>Priced value on matched legs</td><td className="num">{usd(566783471.62)}</td><td className="note">both sides counted, not principal</td></tr>
          <tr data-emphasis><td>Verified flash loans</td><td className="num">{usd(0)}</td><td className="note">no protocol and instruction evidence in this fixture</td></tr>
        </tbody>
      </table>
    </div>

    <p>The classification result is the honest part. All 98 legs were inspected and none carried flash-loan instruction evidence, because the stored rows do not include a transaction type. The app files them as matched round trips with evidence inspected, not as flash loans: a round trip is a pattern, while a flash loan is a claim about what a program was asked to do.</p>

    <Note>
      <p><b>These figures describe the stored sample and the application's accounting rules. They do not establish total incident loss or verified destination settlement.</b></p>
      <p>The totals are not additive: subject and transaction-wide gross flow cover different populations, churn value counts legs rather than principal, and classified outbound is capped by a different figure than either. Subtracting one from another would produce a number this sample cannot support. Nothing here reconciles with an external loss report, and nothing here says who controls the wallet.</p>
    </Note>
  </Section>;
}