import { soltraceSiteUrl } from '@/lib/soltrace-page-meta';

// Paste a shareable Grok Bot template link here. While it is empty, the Setup
// guide keeps its placeholder card and hides the button.
export const GROK_BOT_TEMPLATE_URL = '';

export const grokWalletUrl = wallet => `${soltraceSiteUrl}/trace?address=${encodeURIComponent(wallet)}`;

export const stampUtc = seconds => `${new Date(seconds * 1000).toISOString().replace('T', ' ').slice(0, 16)} UTC`;

// Each preset only changes the task section of the brief. The evidence block is
// the same, so a user can switch presets without losing the trace context.
export const briefPresets = [
  {
    id: 'x-accounts',
    label: 'Find Linked X Accounts & Threads',
    summary: 'Search X for the wallet, deployer, ticker and matching timestamps.',
    task: [
      'Search X for public posts connected to this investigation. Use the wallet address, the token contract, the ticker and the timestamps below.',
      '1. Search the exact wallet address and the token contract, including shortened forms.',
      '2. Identify the token ticker, any launch posts, and public accounts that reference the wallet or the token.',
      '3. Match post times against the on-chain timestamps in this brief.',
      '4. List every finding with the post URL, author handle, post time, and the on-chain fact it lines up with.',
      'Report only what you can verify publicly. Do not attribute ownership or intent.',
    ].join('\n'),
  },
  {
    id: 'full-report',
    label: 'Full On-Chain + X Intel Report',
    summary: 'One observational timeline combining the trail, live X posts and published security reports.',
    task: [
      'Combine the SolTrace trail in this brief with live X posts and published web security reports/news into one observational timeline.',
      '1. Start from the on-chain events below, in time order (noting exact timestamps and comparing them against any known incident windows).',
      '2. Search both X and the public web (official protocol updates, security post-mortems, news articles, and explorer tags) for the target wallet, token contract, earliest funder, and top cluster wallets.',
      '3. Interleave all sources in a single timeline table: Time, Source (On-Chain, X, or Published Report/Web), What Was Observed, Verification Status, and direct Link.',
      '4. Include a short "Public Reports & News" links block at the bottom with direct URLs to any relevant verified disclosures or analyses.',
      '5. Mark anything you could not verify as unverified. Describe what happened, not who is responsible.',
    ].join('\n'),
  },
  {
    id: 'x-reply',
    label: 'X-Ready Forensic Reply',
    summary: 'A short, link-sourced reply or thread ready to paste on X.',
    task: [
      'Write a concise, link-sourced observational summary of this trace that I can paste directly as an X reply or thread.',
      '1. Lead with what was observed: the wallet, the token or incident, and the window the trace covers.',
      '2. Include the key timestamps, the number of top cluster wallets with their direct transfer counts, and any resolved bridge exits.',
      '3. Cite a direct link for every claim: explorer transaction or account, X post, or published report.',
      '4. Search X and the public web for official disclosures, security post-mortems or news about the same wallet, token contract or incident, and include those links only where verified.',
      '5. Format it as a thread of 3 to 5 posts under 280 characters each, or a single reply if it fits, ending with the SolTrace trace link.',
      'Keep it neutral and observational: no accusations, no attributed identity, and nothing you could not verify.',
    ].join('\n'),
  },
  {
    id: 'investigators',
    label: 'Find Active Investigators to Follow',
    summary: 'Surface accounts and threads already tracking this wallet or token.',
    task: [
      'Find public X accounts and threads that are already tracking this wallet, token or incident.',
      '1. Search the wallet address, the token contract and the ticker.',
      '2. Collect investigators, analysts and threads that reference the same addresses or the same incident.',
      '3. For each, give the handle, a thread link, the post date, and how it overlaps with this trace.',
      '4. Rank them by how directly they reference the same addresses.',
      'Only include public accounts and public posts. Do not contact or mention anyone on my behalf.',
    ].join('\n'),
  },
  {
    id: 'watch',
    label: 'Watch Wallet & X Activity (Routine)',
    summary: 'A recurring routine for balance, bridge and X changes.',
    task: [
      'Set up a recurring routine for this investigation.',
      '1. Check the Solana wallet balance and any new transfers since the previous run.',
      '2. Check the bridge destinations listed below for new inbound or outbound activity.',
      '3. Search X for new public mentions of the wallet, the token contract and the ticker.',
      '4. Report only what changed since the last run, with links, in the same observational tone.',
      'Ask me to confirm the interval before you schedule anything.',
    ].join('\n'),
  },
];

const groundRules = [
  'Work from verifiable on-chain data, public X posts, and published security post-mortems, official protocol disclosures, news reports, or public explorer labels (e.g., Solana Foundation updates, CertiK, SlowMist, Chainalysis, Rekt News, Arkham, Chainabuse).',
  'Link every claim directly to its source (explorer tx/account, X post, or published report/article).',
  'Clearly separate verified primary/official disclosures from unverified third-party or community labels, and mark anything that cannot be verified as unverified.',
  'Describe what was observed. Do not state or imply that anyone committed a crime or attribute off-chain identity without a verified public source.',
];

const named = entry => {
  const name = entry?.label || entry?.tag || '';
  return name ? ` (${name})` : '';
};

export function buildGrokBrief(context, presetId) {
  const preset = briefPresets.find(item => item.id === presetId) ?? briefPresets[0];
  const lines = [];
  lines.push('# SolTrace handoff brief', '');
  lines.push(`Prepared for Grok Bot · ${new Date().toISOString().replace('T', ' ').slice(0, 16)} UTC`, '');
  lines.push('## Investigation');
  lines.push(`- Target wallet (Solana): \`${context.wallet}\`${context.walletTag ? ` (${context.walletTag})` : ''}`);
  if (context.label) lines.push(`- Known label: ${context.label}`);
  // The wrapped SOL mint is never the token contract of a wallet.
  lines.push(context.tokenCA
    ? `- Token contract: \`${context.tokenCA}\`${context.tokenSymbol ? ` ($${context.tokenSymbol})` : ''}`
    : '- Token contract: none detected (SOL only)');
  lines.push(`- SolTrace trace: ${context.url}`);
  lines.push(`- Scope: ${context.stats.pages} pages, ${context.stats.transactions} transactions${context.stats.partial ? ', partial trace' : ''}`);
  lines.push('');

  lines.push('## Key evidence in the trace');
  if (context.funder) {
    const f = context.funder;
    lines.push(`- Earliest observed funder (within the fetched trace window): \`${f.address}\`${named(f)}, ${f.amount} on ${f.at}`);
  } else {
    lines.push('- Earliest observed funder: no inflow within the fetched trace window.');
  }
  if (context.clusters.length) {
    lines.push('- Top cluster wallets, by separate transactions (programs, routers, bridges and known service accounts excluded):');
    for (const wallet of context.clusters) {
      lines.push(`  - \`${wallet.address}\`${named(wallet)}: ${wallet.count} ${wallet.count === 1 ? 'transaction' : 'transactions'} (${wallet.inbound} in, ${wallet.outbound} out)`);
    }
  } else {
    lines.push('- Top cluster wallets: none. Every counterparty was a program, router, bridge or known service account.');
  }
  if (context.serviceAccounts?.length) {
    lines.push('- Service / protocol accounts, excluded from the cluster list:');
    for (const account of context.serviceAccounts.slice(0, 12)) {
      lines.push(`  - \`${account.address}\` (${account.reason || 'service account'}): ${account.count} ${account.count === 1 ? 'transaction' : 'transactions'}`);
    }
  }
  const exits = context.exits;
  if (exits?.total) {
    const parts = [`${exits.resolved} resolved EVM destination${exits.resolved === 1 ? '' : 's'}`];
    if (exits.unresolved) parts.push(`${exits.unresolved} unresolved — destination details unavailable`);
    lines.push(`- Bridge exits: ${exits.total} total (${parts.join(', ')})`);
    for (const bridge of exits.destinations) {
      lines.push(`  - ${bridge.chain} \`${bridge.address}\`: ${bridge.amount} via ${bridge.bridge || 'bridge'}, ${bridge.exits} exit${bridge.exits === 1 ? '' : 's'}`);
    }
    for (const hop of exits.unresolved_hops.slice(0, 6)) {
      lines.push(`  - Unresolved ${hop.bridge || 'bridge'} exit: ${hop.amount} on ${hop.at}, signature \`${hop.signature}\`${hop.explorer_url ? ` (${hop.explorer}: ${hop.explorer_url})` : ''}`);
    }
  }
  lines.push('');

  lines.push(`## Workflow: ${preset.label}`);
  lines.push(preset.task);
  lines.push('');

  lines.push('## Ground rules');
  for (const rule of groundRules) lines.push(`- ${rule}`);
  lines.push('');
  return lines.join('\n');
}

export function buildCaseJson(context) {
  return {
    schema: 'soltrace.case.v1',
    generated_at: new Date().toISOString(),
    source: 'SolTrace',
    soltrace_url: context.url,
    investigation: {
      name: context.name || '',
      chain: 'solana',
      wallet: context.wallet,
      label: context.label || '',
      known_tag: context.walletTag || '',
      token_ca: context.tokenCA || '',
      token_symbol: context.tokenSymbol || '',
      pages: context.stats.pages,
      transactions: context.stats.transactions,
      partial: context.stats.partial,
    },
    earliest_observed_funder: context.funder,
    cluster_wallets: context.clusters,
    service_accounts: context.serviceAccounts ?? [],
    bridge_exits: context.exits,
    flows: context.flows,
    disclaimer: 'Observations from retrieved on-chain data. Nothing here establishes ownership, intent or illicit activity.',
  };
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function downloadCaseJson(context) {
  const blob = new Blob([JSON.stringify(buildCaseJson(context), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `soltrace-case-${context.wallet.slice(0, 8)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const starterPrompts = [
  {
    id: 'token-launch',
    title: 'Trace a suspicious token launch',
    body: [
      'Trace the launch of a Solana token and report only what is verifiable.',
      '1. Open https://sol-trace.app, paste the token contract address, and trace the wallets that funded the deployer.',
      '2. Record the first funding transaction, who funded it, and where the deployer funds moved next.',
      '3. Note the launch timestamp and the first liquidity or pool transaction.',
      '4. Search X for the ticker and the contract address around that timestamp.',
      '5. Produce a timeline that separates on-chain facts from public posts, with a link for each.',
      'Do not accuse anyone. Mark anything you cannot verify as unverified.',
    ].join('\n'),
  },
  {
    id: 'bridge-exit',
    title: 'Follow a bridge exit to EVM',
    body: [
      'Follow a Solana bridge exit onto an EVM chain.',
      '1. Trace the wallet on https://sol-trace.app and find transfers into bridge programs (Wormhole, CCTP, Relay, Mayan, deBridge).',
      '2. For each exit, record the destination chain, destination address, amount, and the bridge transaction hash.',
      '3. On the destination explorer, check whether that address received the funds and where they went next.',
      '4. Search X for the destination address and any public posts about the bridge transaction.',
      'Report the trail in order, with links, and flag every hop you could not verify.',
    ].join('\n'),
  },
  {
    id: 'shared-funders',
    title: 'Map shared funders across top holders',
    body: [
      'Map shared funding across the top holders of a Solana token.',
      '1. List the top holders from a public explorer.',
      '2. For each holder, find the first incoming SOL transfer and the wallet that sent it.',
      '3. Group holders that share a funder or a funding window.',
      '4. Note how many holders each funder touches and the amounts involved.',
      '5. Search X for the funder addresses to see whether any are publicly identified.',
      'Present the groups as observations with addresses and links, and state that a shared funder is not proof of common ownership.',
    ].join('\n'),
  },
  {
    id: 'monitoring',
    title: 'Set up a daily monitoring routine',
    body: [
      'Set up a daily monitoring routine for a wallet I will give you.',
      'Each run:',
      '1. Check the Solana wallet balance and any new transfers since the previous run.',
      '2. Check the bridge destination addresses for new inbound or outbound activity.',
      '3. Search X for new public mentions of the wallet address, token contract and ticker.',
      '4. Report only what changed, with transaction links and post links.',
      'Ask me for the wallet address and the run time before you schedule anything.',
    ].join('\n'),
  },
  {
    id: 'feedback',
    title: 'Send Feature Request or Feedback to SolTrace',
    body: [
      'Send a feature request or bug report to the SolTrace team for me.',
      '1. Open https://sol-trace.app?feedback=1 in a browser.',
      '2. Choose "Grok Bot" as the submission source.',
      '3. Fill in the category, a short title and the details of my suggestion or bug report.',
      '4. Show me the wording first and wait for my confirmation before you submit it.',
      '5. Report back the confirmation message the form shows.',
    ].join('\n'),
  },
];