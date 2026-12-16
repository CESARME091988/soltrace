// Contextual help registry for the Trace guide.
//
// Each entry names a real, currently rendered control by a selector that exists
// in the app. If the selector does not resolve on the current screen the entry
// is skipped and reported as unmapped rather than pointing at nothing.
export const guideTargets = [
  {
    id: 'search',
    route: '^/',
    selectors: ['[aria-label="Search SolTrace, open the command palette"]'],
    name: 'Search and command palette',
    purpose: 'Jump to a module, a saved case or an action without hunting through the workspace.',
    how: 'Opens the palette; typing filters the commands it already knows.',
    changes: 'Only where you are. It never changes a case.',
    limits: 'It searches the app, not the chain.',
    example: 'Type “investigations” to reach your saved work.',
    next: 'Open it once and try a single command.',
  },
  {
    id: 'modules',
    route: '^/$',
    selectors: ['.st-module'],
    name: 'Applications',
    purpose: 'Every module of the workspace, including the trace tool, case files, discover and knowledge.',
    how: 'Each tile opens that module. Locked tiles need a signed-in account.',
    changes: 'Navigation only.',
    limits: 'Signed-out visitors see the modules they are allowed to open.',
    example: 'Trace opens the start screen where a wallet address goes.',
    next: 'Open Trace to see the address field.',
  },
  {
    id: 'address',
    route: '^/trace/?$',
    selectors: ['#trace-address'],
    name: 'Wallet address field',
    purpose: 'Where a public Solana address is pasted. No wallet connection, no signature, no key.',
    how: 'The address is checked locally against Solana address rules before anything is sent.',
    changes: 'Nothing until you click Trace wallet.',
    limits: 'Solana only. An EVM or Bitcoin address will be rejected here.',
    example: 'Paste any public Solana wallet address.',
    next: 'Paste an address and watch the validation line.',
  },
  {
    id: 'budget',
    route: '^/trace/?$',
    selectors: ['#trace-wallet-form select'],
    name: 'Page budget and depth',
    purpose: 'Sets how many Helius pages the trace may read and how far counterparties are followed.',
    how: 'The budget is a cap, not a promise: the trace stops at the end of history or at the cap, whichever comes first.',
    changes: 'The scope of what gets retrieved and stored for this case.',
    limits: 'A larger budget takes longer and reads more pages. Nothing is charged per page here.',
    example: 'Twenty-five pages suits a quick look at recent activity.',
    next: 'Leave the default for a first run.',
  },
  {
    id: 'start',
    route: '^/trace/?$',
    selectors: ['#trace-wallet-form button[type="submit"]'],
    name: 'Start the trace',
    purpose: 'Begins capture with the address and scope you set.',
    how: 'Pages are read from Helius, saved as they arrive, and the report opens on what was retrieved.',
    changes: 'Creates or extends a saved investigation for your account.',
    limits: 'A rate limit or an interrupted tab can stop capture; progress is checkpointed and can be resumed.',
    example: 'One click starts the run; there is no second confirmation.',
    next: 'Start it, then follow the counts as they arrive.',
  },
  {
    id: 'views',
    route: '^/trace/[^/]+$',
    selectors: ['.trace-view-switch button'],
    name: 'Map, full investigation and section view',
    purpose: 'Three ways to read the same document: the section map, one open section, or the whole investigation scrolling as one page.',
    how: 'Switching view never re-runs anything; it re-frames data already loaded.',
    changes: 'Presentation only.',
    limits: 'A section that is conditional on your data may not exist in every case.',
    example: 'Open a section from the map, then go back with the same filters kept.',
    next: 'Try the full investigation once to see every band in order.',
  },
  {
    id: 'zone',
    route: '^/trace/[^/]+$',
    selectors: ['.trace-view-zone button'],
    name: 'Time zone',
    purpose: 'Reads every timestamp in UTC or in your local zone.',
    how: 'The choice is applied to the whole document, including the history bars and the chronology.',
    changes: 'Labels and day grouping only. Stored times do not change.',
    limits: 'A day boundary can differ between the two views, so counts per day can shift.',
    example: 'UTC is the default so a timestamp can be matched to an explorer.',
    next: 'Compare one timestamp in both zones.',
  },
  {
    id: 'sections',
    route: '^/trace/[^/]+$',
    selectors: ['a[href="#transfers"]'],
    name: 'Section index',
    purpose: 'Jumps between the sections of the full investigation.',
    how: 'Each link scrolls to a band that exists in this case.',
    changes: 'Scroll position only.',
    limits: 'Sections that are conditional on your data are absent from the index.',
    example: 'Transfers is where individual rows and explorer links live.',
    next: 'Open Transfers and select one row.',
  },
  {
    id: 'report',
    route: '^/trace/[^/]+$',
    selectors: ['#trace-report'],
    name: 'The investigation document',
    purpose: 'The whole report: value moved, summary, signals, holdings, history, counterparties, priced transfers, timeline, transfers, bridges, case notes and the case report.',
    how: 'Every band reads from the same retrieved pages, so the numbers agree.',
    changes: 'Nothing until you ask it to price, save, export or share.',
    limits: 'It describes the retrieved pages. Partial capture says so.',
    example: 'The header states pages read, depth and how many transfers bridged out.',
    next: 'Start with the summary, then follow the largest flow.',
  },
  {
    id: 'grok',
    route: '.*',
    selectors: ['[aria-label="Connect Grok Bot"]'],
    name: 'Grok Bot handoff',
    purpose: 'Hands a prepared brief to an assistant when you choose to.',
    how: 'Only a manual action sends the brief; nothing is transmitted automatically.',
    changes: 'Opens the handoff dialog with a preview of what would be shared.',
    limits: 'The guide never triggers it, and private notes stay out of public views.',
    example: 'Use it when you want a second reading of the evidence.',
    next: 'Nothing to do now. It stays optional.',
  },
  {
    id: 'feedback',
    route: '.*',
    selectors: ['[aria-label="Send feedback"]'],
    name: 'Feedback',
    purpose: 'Reports a bug or asks for a feature without leaving the workspace.',
    how: 'Opens the feedback form with optional trace context.',
    changes: 'Creates a feedback record. It does not touch your case.',
    limits: 'Do not paste private evidence into the message.',
    example: 'A control that behaves oddly is worth reporting with the trace attached.',
    next: 'Keep it for when something actually breaks.',
  },
];

export function resolveTargets(pathname) {
  if (typeof document === 'undefined') return { steps: [], unmapped: [] };
  const steps = [];
  const unmapped = [];
  for (const entry of guideTargets) {
    if (!new RegExp(entry.route).test(pathname || '/')) continue;
    const element = entry.selectors.map(selector => document.querySelector(selector)).find(Boolean);
    if (element) steps.push({ ...entry, element });
    else unmapped.push(entry.name);
  }
  return { steps, unmapped };
}