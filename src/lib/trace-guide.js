// Deterministic narration for the Trace guide.
//
// Every figure comes from the report context the open case publishes. Nothing
// here estimates, predicts, prices, fetches or describes a case that is not the
// one on screen, and nothing leaves the browser.
import { formatUnits } from '@/components/Amount';
import { tokenName } from '@/lib/trace-model';

const count = value => Number(value || 0).toLocaleString('en-US');
const plural = (value, one, many) => `${count(value)} ${Number(value) === 1 ? one : many}`;
const short = address => (address && address.length > 16 ? `${address.slice(0, 6)}…${address.slice(-6)}` : address || 'an unknown address');

const usdText = value => {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return number.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: number >= 1000 ? 0 : 2 });
};

const stamp = (seconds, zone) => {
  if (!seconds) return null;
  const options = { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: zone === 'utc' ? 'UTC' : undefined };
  return `${new Date(seconds * 1000).toLocaleString('en-US', options)} ${zone === 'utc' ? 'UTC' : 'local'}`;
};

export const amountText = entry => (entry ? `${formatUnits(entry.units, entry.decimals)} ${tokenName(entry.token)}` : '');

export function buildCaptureSummary(ctx) {
  if (!ctx) return null;
  const lines = [
    `${plural(ctx.transactions, 'transaction', 'transactions')} read from ${plural(ctx.pages, 'retrieved page', 'retrieved pages')}.`,
    `${plural(ctx.legs, 'direct transfer', 'direct transfers')} to or from this wallet, across ${plural(ctx.peers, 'counterparty', 'counterparties')}.`,
  ];
  if (ctx.from && ctx.to) lines.push(`Observed activity runs ${stamp(ctx.from, ctx.zone)} to ${stamp(ctx.to, ctx.zone)}, ${plural(ctx.activeDays, 'active day', 'active days')}.`);
  if (ctx.failed) lines.push(`${plural(ctx.failed, 'transaction', 'transactions')} in the retrieved pages failed and moved nothing.`);
  const stop = ctx.partial
    ? `Capture stopped after ${plural(ctx.pages, 'page', 'pages')} with ${count(ctx.remaining)} more queued in this scope. Only the retrieved pages are described here.`
    : `Capture reached the end of the selected scope at ${plural(ctx.pages, 'page', 'pages')}.`;
  return { lines, stop };
}

function followUpsFor(ctx) {
  const items = [
    { id: 'why-path', label: 'Why this path?' },
    { id: 'other-explanations', label: 'What else could explain it?' },
    { id: 'evidence', label: 'Show the evidence' },
  ];
  if (ctx.priced && (ctx.priced.toBridgesUsd > 0 || ctx.priced.toExchangesUsd > 0)) items.push({ id: 'gross-vs-exits', label: 'Why do gross flow and exits differ?' });
  items.push({ id: 'next-check', label: 'What should I check next?' });
  return items;
}

export function buildInsight(ctx) {
  if (!ctx) return null;
  if (!ctx.transactions) {
    return {
      headline: 'No transfers were retrieved for this wallet yet.',
      facts: ['The retrieved pages contain no successful transfers involving this address.'],
      caveats: ['An empty result is not clearance. Check the date window, the starting signature, and whether the activity sits on a different address.'],
      evidence: null,
      followUps: [],
    };
  }
  const extra = ctx.priced ? Math.max(0, ctx.priced.pricedCount - ctx.legs) : 0;
  let headline = `I found ${plural(ctx.transactions, 'transaction', 'transactions')}. They contain ${plural(ctx.legs, 'direct transfer', 'direct transfers')}.`;
  if (extra) headline += ` The pricing table includes ${plural(extra, 'additional transfer', 'additional transfers')} between other addresses.`;

  const facts = [];
  const biggest = ctx.largest;
  if (biggest) {
    const value = usdText(biggest.usd);
    facts.push(`The largest single flow is ${amountText(biggest)} ${biggest.inbound ? 'in from' : 'out to'} ${short(biggest.counterparty)}${value ? `, about ${value} at the time it moved` : ', with no historical price for that moment'}.`);
  }
  if (ctx.priced) {
    facts.push(`Pricing covers ${plural(ctx.priced.pricedCount, 'transfer', 'transfers')} with a historical price and leaves ${plural(ctx.priced.unpricedCount, 'transfer', 'transfers')} unpriced${ctx.priced.tracePages ? `, from the ${plural(ctx.priced.tracePages, 'page', 'pages')} traced when pricing ran` : ''}.`);
  }
  if (ctx.bridgeCount) {
    // Detected and identified are two different counts: a hop is only a
    // destination when the lookup returned one.
    const destinations = ctx.bridges;
    const identified = destinations ? `; ${plural(destinations.resolved, 'destination', 'destinations')} resolved` : '';
    facts.push(`${plural(ctx.bridgeCount, 'bridge transfer', 'bridge transfers')} were detected from the programs the transactions invoked${identified}. A bridge transfer does not prove receipt on the destination chain.`);
  }
  // The reconciled population: one row per request, so a request settled over
  // several legs is one settlement and a refunded request is never counted as one.
  if (ctx.priced?.bridgeRequests) facts.push(`${plural(ctx.priced.bridgeRequests, 'bridge request was', 'bridge requests were')} reconciled: ${ctx.priced.bridgeVerifiedSettlements ?? 0} with verified destination settlement, ${ctx.priced.bridgeRefundedRequests ?? 0} refunded, and the exit figure is net of those refunds.`);
  if (ctx.poisoning) facts.push(`${plural(ctx.poisoning, 'lookalike dust transfer was', 'lookalike dust transfers were')} set aside as address poisoning and are excluded from the totals unless you reveal them.`);

  const caveats = [
    'These are transfers observed in the retrieved pages. Consecutive transfers do not establish that the same funds moved.',
    'Labels come from a public table or from your own private labels; a label is an attribution, not a finding.',
  ];
  if (ctx.partial) caveats.push('Capture is partial, so anything outside the retrieved pages is unknown, not absent.');
  if (ctx.priced?.unpricedCount) caveats.push('Unpriced transfers have no known dollar value; they are not zero.');

  const evidence = biggest
    ? { section: 'transfers', wallet: biggest.counterparty, label: `Highlight the ${amountText(biggest)} transfer` }
    : { section: 'transfers', label: 'Open the transfers table' };

  return { headline, facts, caveats, evidence, followUps: followUpsFor(ctx) };
}

const paragraphs = list => list.filter(Boolean);

export function answerQuestion(id, ctx) {
  if (!ctx) return null;
  const insight = buildInsight(ctx);
  const biggest = ctx.largest;
  switch (id) {
    case 'why-path':
      return {
        id,
        title: 'Why this path?',
        body: paragraphs([
          `The graph joins this wallet to ${short(ctx.wallet)}'s counterparties one transaction at a time: each line is a transfer read from a retrieved page, in the direction it settled.`,
          biggest ? `The strongest line is ${amountText(biggest)} ${biggest.inbound ? 'from' : 'to'} ${short(biggest.counterparty)}, which is why it is offered as the first piece of evidence.` : null,
          'A line means the two addresses appear in the same transfer. It does not mean one controls the other, and it does not mean the value continued onward.',
        ]),
        evidence: insight?.evidence ?? null,
      };
    case 'other-explanations':
      return {
        id,
        title: 'What else could explain it?',
        body: paragraphs([
          'Plausible explanations, none of them established by the retrieved data:',
          '• A shared service address, such as an exchange deposit or a router, that many unrelated users send through.',
          '• The wallet receiving or sending on behalf of someone else, for example a withdrawal from an exchange.',
          '• An internal move between accounts the same operator controls.',
          '• A swap or liquidity operation where both sides of the transfer belong to the same pool.',
          '• Timing that looks deliberate but is ordinary automation, batching or retries.',
          '• Missing history: earlier funding outside the retrieved window would change the reading.',
        ]),
        evidence: insight?.evidence ?? null,
      };
    case 'evidence':
      return {
        id,
        title: 'Show the evidence',
        body: paragraphs([
          `Everything here resolves to the retrieved pages of this case: ${plural(ctx.transactions, 'transaction', 'transactions')}, ${plural(ctx.legs, 'direct transfer', 'direct transfers')}${ctx.priced ? `, ${plural(ctx.priced.pricedCount, 'priced row', 'priced rows')}` : ''}.`,
          'The Transfers table lists each row with its signature and an explorer link; the Timeline orders them and marks the gaps; Priced transfers adds the historical price, its source and its confidence.',
          'You can also open any signature on the network explorer to check it against the source itself.',
        ]),
        evidence: insight?.evidence ?? null,
      };
    case 'gross-vs-exits':
      return {
        id,
        title: 'Why do gross transfer volume and outbound value differ?',
        body: paragraphs([
          ctx.priced ? `Gross transfer volume adds up every priced transfer, including money that came back to this wallet, so repeated movement is counted each time it happened: ${usdText(ctx.priced.totalUsd) ?? 'no priced total'}.` : 'Gross transfer volume is not available until the transfers are priced.',
          ctx.priced ? `Classified outbound value only counts transfers that left toward a bridge initiation (${usdText(ctx.priced.toBridgesUsd) ?? '$0'}) or exchange (${usdText(ctx.priced.toExchangesUsd) ?? '$0'}), net of verified bridge refunds and excluding matched round trips.` : null,
          'The difference is money that stayed inside the traced set, returned, or was never traced further. It is not a loss, and neither figure is a finding.',
        ]),
        evidence: ctx.priced ? { section: 'value', label: 'Open Value moved' } : null,
      };
    case 'next-check':
      return {
        id,
        title: 'What should I check next?',
        body: paragraphs([
          biggest ? `Start with the largest flow (${amountText(biggest)} with ${short(biggest.counterparty)}) and confirm the direction and the timestamp on the explorer.` : 'Start with the earliest transaction in the Timeline.',
          'Label the counterparties you can identify, then re-read the summary: a labeled deposit address changes what the exits mean.',
          ctx.bridgeCount ? 'For each bridge transfer, resolve the destination and verify receipt there; a program reference is not receipt.' : 'If the wallet only interacts with programs, check the program accounts before reading any pattern into the flow.',
          ctx.partial ? `Capture is partial (${count(ctx.remaining)} pages still queued). Resume the trace before drawing a conclusion about what is missing.` : 'Capture reached the end of the selected scope, but that scope is not the whole chain history.',
        ]),
        evidence: { section: 'timeline', label: 'Open the Timeline' },
      };
    default:
      return null;
  }
}

export function matchQuestion(text) {
  const value = String(text || '').toLowerCase();
  if (!value.trim()) return null;
  if (/gross|exit|differ/.test(value)) return 'gross-vs-exits';
  if (/evidence|proof|show|source|explorer/.test(value)) return 'evidence';
  if (/else|other|alternative|explain|why/.test(value)) return 'other-explanations';
  if (/next|check|should|recommend/.test(value)) return 'next-check';
  return null;
}

export const guideLimitation = 'I can only answer from this case’s retrieved data. Free-text questions are matched to a fixed set of evidence-backed answers; no model is called and nothing is sent anywhere.';