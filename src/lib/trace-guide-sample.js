// A synthetic walkthrough. Clearly fictional, entirely local, and never mixed
// with a real case: it creates nothing, queries nothing and stores nothing.
export const sampleSteps = [
  {
    id: 'sample-capture',
    title: 'Capture',
    lines: [
      'Sample case: a wallet receives 100 SOL, then sends 82 SOL onward in the same hour.',
      'Trace reads finalized pages and counts what it actually retrieved: transactions, direct transfers, counterparties and the dates covered.',
      'Nothing is estimated. If capture stopped early, the guide says so instead of implying full history.',
    ],
  },
  {
    id: 'sample-pattern',
    title: 'Pattern worth checking',
    lines: [
      'The largest outgoing transfer is offered first, with its amount, counterparty and the moment it moved.',
      'That is a description of the retrieved transfers, not a claim that the same funds moved.',
      'Weak interpretations are listed too: a prior balance, an excluded fee, or missing history can all explain the same shape.',
    ],
  },
  {
    id: 'sample-verify',
    title: 'Verify',
    lines: [
      'Every claim in the guide resolves to a row in the case: the transfers table, the timeline, the priced rows or the explorer.',
      'Selecting a wallet or a transaction in the real report updates the guide in place.',
    ],
  },
];

export const sampleNotice = 'Synthetic example. These numbers are fictional and are not part of any case in your workspace.';